"""Recompute 17 modeled cap counts on three preselected blocks per sampled day."""
import argparse
import json
import os
import sys
from pathlib import Path
from urllib.parse import quote

REPLAY = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPLAY))
import blocks


def compare(slot, row):
    body = blocks.rpc("getBlock", [slot, blocks.OPTS])
    if not body.get("result"):
        raise ValueError(f"Missing finalized slot {slot}")
    curve = [0] * 17
    measured = 0
    for i, tx in enumerate(body["result"]["transactions"]):
        result = blocks.measure(0, i, tx)
        if result is None:
            continue
        size = result[7] + result[3] * blocks.SLOTS["ml_dsa_44"]
        for j in range(len(curve)):
            curve[j] += int(size > 8192 + j * 512)
        measured += 1
    if row["unencodable"] or measured != row["nonVotes"] or curve != row["curve"]:
        raise ValueError(f"Wire model disagreement or missing evidence at slot {slot}")
    return measured


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("start")
    args = parser.parse_args()
    from datetime import date

    start = date.fromisoformat(args.start).isoformat()
    directory = REPLAY / "laserstream" / "out" / ("week-" + start)
    bounds = json.loads((directory / "plan.json").read_text())
    if len(bounds) != 8:
        raise ValueError("Expected eight UTC boundaries")
    blocks.RPC = "https://mainnet.helius-rpc.com/?api-key=" + quote(os.environ["HELIUS_API_KEY"], safe="")
    count = total = 0
    for lo, hi in zip(bounds, bounds[1:]):
        for interval in (2, 722, 1437):
            slot = lo + ((2 * interval + 1) * (hi - lo)) // 2880
            row = json.loads((directory / f"{slot}.json").read_text())
            if row["slot"] != slot or row.get("unavailable"):
                raise ValueError(f"Unavailable validation slot {slot}")
            total += compare(slot, row)
            count += 1
    print(f"Matched {count} finalized blocks, {total} non-vote transactions, 17 caps per block")


if __name__ == "__main__":
    main()
