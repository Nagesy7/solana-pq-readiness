import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from scripts import validator_demand as demand


def fixture(
    start: str,
    end: str,
    *,
    blocks: int = 1,
    transactions: int = 20,
    observed_cu: int = 9,
    delta: int = 1,
):
    return {
        "start": start,
        "end": end,
        "blocks": blocks,
        "transactions": transactions,
        "missingCu": 0,
        "observedExecutionCu": observed_cu,
        "scenarios": {
            str(adoption): {"packedDelta": delta} for adoption in demand.ADOPTIONS
        },
    }


def result(slot: int, timestamp: int, *, delta: int = 1):
    return {
        "slot": slot,
        "time": timestamp,
        "measured": 20,
        "missingCu": 0,
        "observedCu": 9,
        "scenarios": [
            {
                "adoption": adoption,
                "packed8": 10,
                "packed12": 10 + delta,
                "packedBytes8": adoption * 100,
                "packedBytes12": adoption * 100 + 50,
            }
            for adoption in demand.ADOPTIONS
        ],
    }


class ValidatorDemandTests(unittest.TestCase):
    def test_summarizes_packed_entry_bytes_without_source_identity(self):
        fixtures = [fixture("2026-01-01T00:00:00Z", "2026-01-01T00:15:00Z")]
        row = result(100, demand._timestamp(fixtures[0]["start"]))
        report = demand.aggregate(
            [demand._journal_row(100, row["time"], json.dumps(row))],
            fixtures,
            minimum_blocks=1,
        )

        self.assertEqual(report["source"], "Helius LaserStream")
        self.assertIn("not measured validator disk I/O", report["scope"])
        self.assertNotIn("slot", json.dumps(report))
        scenario = report["scenarios"][-1]
        self.assertEqual(scenario["adoption"], 100)
        self.assertEqual(
            scenario["eight"],
            {"bytes": 10000, "packed": 10, "p95": 10000, "p99": 10000, "peak": 10000},
        )
        self.assertEqual(scenario["twelve"]["bytes"], 10050)
        self.assertEqual(
            report["intervals"][0]["scenarios"][-1],
            {"adoption": 100, "eight": 10000, "twelve": 10050},
        )

    def test_rejects_mismatched_frozen_counts_and_missing_telemetry(self):
        fixtures = [fixture("2026-01-01T00:00:00Z", "2026-01-01T00:15:00Z")]
        row = result(100, demand._timestamp(fixtures[0]["start"]))
        parsed = demand._journal_row(100, row["time"], json.dumps(row))
        bad_transactions = [dict(parsed, measured=21)]
        with self.assertRaisesRegex(ValueError, "does not match"):
            demand.aggregate(bad_transactions, fixtures, minimum_blocks=1)
        with self.assertRaisesRegex(ValueError, "missing compute"):
            demand.aggregate([dict(parsed, missingCu=1)], fixtures, minimum_blocks=1)

    def test_rejects_mismatched_block_count_and_impossible_packing_arms(self):
        fixtures = [fixture("2026-01-01T00:00:00Z", "2026-01-01T00:15:00Z", blocks=2)]
        timestamp = demand._timestamp(fixtures[0]["start"])
        parsed = demand._journal_row(100, timestamp, json.dumps(result(100, timestamp)))
        with self.assertRaisesRegex(ValueError, "block count"):
            demand.aggregate([parsed], fixtures, minimum_blocks=1)

        malformed = result(100, timestamp)
        malformed["scenarios"][0]["packed8"] = 21
        with self.assertRaisesRegex(ValueError, "exceeds"):
            demand._journal_row(100, timestamp, json.dumps(malformed))
        malformed = result(100, timestamp)
        malformed["scenarios"][0]["packedBytes8"] = demand.PACKING_BYTE_LIMIT + 1
        with self.assertRaisesRegex(ValueError, "block limit"):
            demand._journal_row(100, timestamp, json.dumps(malformed))
        malformed = result(100, timestamp)
        malformed["scenarios"][0].update(packed8=0, packedBytes8=1)
        with self.assertRaisesRegex(ValueError, "zero packed"):
            demand._journal_row(100, timestamp, json.dumps(malformed))
        malformed = result(100, timestamp)
        malformed["scenarios"][0].update(packed8=1, packedBytes8=55)
        with self.assertRaisesRegex(ValueError, "entry overhead"):
            demand._journal_row(100, timestamp, json.dumps(malformed))
        malformed = result(100, timestamp)
        malformed["scenarios"][0]["adoption"] = 10.0
        with self.assertRaisesRegex(ValueError, "adoption"):
            demand._journal_row(100, timestamp, json.dumps(malformed))

    def test_loads_journal_read_only_and_rejects_identity_mismatch(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "journal.sqlite"
        timestamp = demand._timestamp("2026-01-01T00:00:00Z")
        valid = result(100, timestamp)
        with closing(sqlite3.connect(path)) as db, db:
            db.execute(
                "CREATE TABLE slots(slot INTEGER PRIMARY KEY, time INTEGER NOT NULL, result TEXT NOT NULL)"
            )
            db.execute(
                "INSERT INTO slots VALUES (?, ?, ?)",
                (100, timestamp, json.dumps(valid)),
            )
        self.assertEqual(
            demand.load_journal(path, timestamp, timestamp + 60)[0]["slot"], 100
        )
        with closing(sqlite3.connect(path)) as db, db:
            db.execute(
                "UPDATE slots SET result = ?", (json.dumps(dict(valid, slot=101)),)
            )
        with self.assertRaisesRegex(ValueError, "identity"):
            demand.load_journal(path, timestamp, timestamp + 60)

    def test_frozen_fixtures_are_contiguous_and_complete(self):
        intervals = demand.load_fixture_intervals()
        self.assertEqual(len(intervals), 32)
        self.assertEqual(intervals[0]["start"], "2026-12-26T19:53:00Z")
        self.assertEqual(intervals[-1]["end"], "2026-12-27T03:53:00Z")
        self.assertTrue(
            all(row["missingCu"] == 0 and row["blocks"] >= 4000 for row in intervals)
        )


if __name__ == "__main__":
    unittest.main()
