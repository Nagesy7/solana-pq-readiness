"""Tests for disjoint packing-distribution summaries.

These fixtures deliberately keep one block per minute so the assertions are
about interval boundaries and accounting, rather than the size of the
production journal.
"""

import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from scripts import peak_byte_pressure as peak


def result(timestamp: int, *, delta: int = 0, missing: int = 0) -> dict:
    """Return one journal row with a known 100% packing delta."""

    return {
        "time": timestamp,
        "measured": 12,
        "missingCu": missing,
        "observedCu": 10,
        "scenarios": [
            {
                "adoption": adoption,
                "byteLimited12": 1 if adoption == 100 and delta < 0 else 0,
                "cuLimited12": 0,
                "packed8": 10,
                "packed12": 10 + (delta if adoption == 100 else 0),
            }
            for adoption in peak.ADOPTIONS
        ],
    }


class PackingDistributionTests(unittest.TestCase):
    def database(self, rows):
        temporary = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
        temporary.close()
        path = Path(temporary.name)
        with closing(sqlite3.connect(path)) as db:
            with db:
                db.execute(
                    "CREATE TABLE slots(slot INTEGER PRIMARY KEY, time INTEGER NOT NULL, result TEXT NOT NULL)"
                )
                for slot, timestamp, value in rows:
                    db.execute(
                        "INSERT INTO slots VALUES (?, ?, ?)",
                        (slot, timestamp, json.dumps({**value, "slot": slot})),
                    )
        self.addCleanup(path.unlink)
        return path

    def rows(self, *, minutes=240, missing_at=None):
        start = peak.parse_start("2026-12-26T19:53:00Z")
        values = []
        for minute in range(minutes):
            delta = 0 if minute < 15 else -1 if minute == 15 else 2
            values.append(
                (
                    minute,
                    start + minute * 60,
                    result(
                        start + minute * 60,
                        delta=delta,
                        missing=1 if minute == missing_at else 0,
                    ),
                )
            )
        return start, values

    def test_disjoint_intervals_keep_boundaries_and_account_for_losses(self):
        start, rows = self.rows()
        output = peak.distribution(self.database(rows), start, minutes=240, min_blocks=1)

        self.assertEqual(len(output["intervals"]), 16)
        self.assertEqual(output["intervals"][0]["start"], "2026-12-26T19:53:00Z")
        self.assertEqual(output["intervals"][0]["end"], "2026-12-26T20:08:00Z")
        self.assertEqual(output["intervals"][1]["start"], "2026-12-26T20:08:00Z")

        first = output["intervals"][0]["scenarios"]["100"]
        self.assertEqual(first["positiveBlocks"], 0)
        self.assertEqual(first["negativeBlocks"], 0)
        self.assertEqual(first["tiedBlocks"], 15)
        self.assertEqual(first["grossGain"], 0)
        self.assertEqual(first["grossLoss"], 0)
        self.assertEqual(first["packedDelta"], 0)

        second = output["intervals"][1]["scenarios"]["100"]
        self.assertEqual(second["positiveBlocks"], 14)
        self.assertEqual(second["negativeBlocks"], 1)
        self.assertEqual(second["tiedBlocks"], 0)
        self.assertEqual(second["grossGain"], 28)
        self.assertEqual(second["grossLoss"], 1)
        self.assertEqual(second["packedDelta"], 27)

        total = output["totals"]["scenarios"]["100"]
        self.assertEqual(total["positiveBlocks"], 224)
        self.assertEqual(total["negativeBlocks"], 1)
        self.assertEqual(total["tiedBlocks"], 15)
        self.assertEqual(total["grossGain"], 448)
        self.assertEqual(total["grossLoss"], 1)
        self.assertEqual(total["packedDelta"], 447)

    def test_frozen_intervals_reconcile_with_published_totals(self):
        root = Path(__file__).resolve().parents[1]
        report = json.loads((root / "replay/laserstream/fixtures/packing-distribution.json").read_text())
        intervals = report["intervals"]
        self.assertEqual(len(intervals), 16)
        for previous, following in zip(intervals, intervals[1:]):
            self.assertEqual(previous["end"], following["start"])
        self.assertEqual(peak.combine(intervals), report["totals"])
        self.assertEqual(report["totals"]["blocks"], 66551)
        self.assertEqual(report["totals"]["transactions"], 28995178)
        for row in intervals:
            for values in row["scenarios"].values():
                self.assertEqual(values["positiveBlocks"] + values["tiedBlocks"] + values["negativeBlocks"],
                                 row["blocks"])
                self.assertEqual(values["grossGain"] - values["grossLoss"], values["packedDelta"])
        full = report["totals"]["scenarios"]["100"]
        self.assertEqual((full["negativeBlocks"], full["grossLoss"], full["packedDelta"]), (166, 1554, 637501))

    def test_rejects_missing_compute_telemetry(self):
        start, rows = self.rows(missing_at=7)
        with self.assertRaisesRegex(ValueError, "compute telemetry"):
            peak.distribution(self.database(rows), start, minutes=240, min_blocks=1)

    def test_rejects_underfilled_intervals(self):
        start, rows = self.rows()
        with self.assertRaisesRegex(ValueError, "minimum|underfilled|blocks"):
            peak.distribution(self.database(rows), start, minutes=240, min_blocks=16)

    def test_rejects_incomplete_15_minute_duration(self):
        start, rows = self.rows(minutes=239)
        with self.assertRaisesRegex(ValueError, "15|duration|complete"):
            peak.distribution(self.database(rows), start, minutes=239, min_blocks=1)


if __name__ == "__main__":
    unittest.main()
