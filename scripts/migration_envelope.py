#!/usr/bin/env python3
"""Bound post-quantum registry registrations by a block quota and saved block aggregates.

This is an offline arithmetic envelope.  It does not model transaction rank, arrival,
lock conflicts, fees, users, wallets, or how long a real campaign would take.
"""
import argparse
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "replay"))

import fees  # noqa: E402
from scripts import migration  # noqa: E402

FILE = ROOT / "data/migration-envelope.json"
SHARES = (10, 25, 50)
ENTRY_OVERHEAD = 56
REGISTER = {
    "unique_payer": {
        "requested_compute_units": migration.REGISTER_CU,
        "charged_compute_units": migration.REGISTER_CU,
        "entry_bytes": migration.REGISTER_BYTES + ENTRY_OVERHEAD,
        "shared_account_compute_units": None,
    },
    # This sensitivity case adds one sponsor signature and treats that signer as
    # a shared writable account.  It is an upper bound because scheduler locks
    # and account layout are intentionally outside this aggregate model.
    "shared_sponsor": {
        "requested_compute_units": migration.REGISTER_CU + migration.SIGNATURE_CU,
        "charged_compute_units": migration.REGISTER_CU + migration.SIGNATURE_CU,
        "entry_bytes": migration.REGISTER_BYTES + 64 + ENTRY_OVERHEAD,
        "shared_account_compute_units": migration.REGISTER_CU + migration.SIGNATURE_CU,
    },
}


def build_limits():
    """Read the pinned limits from the saved migration input without a network call."""
    saved = json.loads((ROOT / "data/migration.json").read_text())
    return saved["limits"]


def capacity(compute, entry_bytes, shape, limits, share=100):
    # Keep the account cap separate from total compute. It applies only to the
    # shared-sponsor sensitivity case.
    count = min(
        compute * share // 100 // shape["requested_compute_units"],
        entry_bytes * share // 100 // shape["entry_bytes"],
    )
    if shape["shared_account_compute_units"]:
        count = min(
            count,
            limits["account_compute_units"] // shape["shared_account_compute_units"],
        )
    return int(max(0, count))


def aggregate(sample, limits):
    """Return residual arithmetic bounds for each frozen nearly-full block."""
    out = []
    for block in sorted(set(sample.block.tolist())):
        own = sample.block == block
        requested = int(sample.requested_cost[own].sum())
        charged = int(sample.cost_units[own].sum())
        entries = int((sample.bytes[own] + ENTRY_OVERHEAD).sum())
        # A negative remainder is valid for an aggregate because this model does
        # not reproduce timing or account limits. Clamp only when counting a
        # hypothetical registration after that aggregate.
        out.append(
            {
                "block": block,
                "requested_compute_remaining": max(0, limits["compute_units"] - requested),
                "charged_compute_remaining": max(0, limits["compute_units"] - charged),
                "entry_bytes_remaining": max(0, limits["entry_bytes"] - entries),
            }
        )
    return out


def quantiles(values):
    values = sorted(values)
    return {str(p): values[(len(values) - 1) * p // 100] for p in (0, 50, 100)}


def build():
    limits = build_limits()
    sample = fees.load()
    full = sample.full
    selected = type("Selected", (), {})()
    for name in ("block", "requested_cost", "cost_units", "bytes"):
        setattr(selected, name, getattr(sample, name)[full])
    # Inclusion's saved rows are exactly the nearly-full fee rows. Keep this
    # check as a reproducibility contract rather than inferring their count.
    rows = sum(1 for _ in gzip.open(ROOT / "replay/inclusion.csv.gz", "rt")) - 1
    if rows != len(selected.block):
        raise ValueError("inclusion rows do not match frozen nearly-full fee rows")
    blocks = aggregate(selected, limits)
    models = {}
    for name, shape in REGISTER.items():
        quota = {
            str(share): capacity(limits["compute_units"], limits["entry_bytes"], shape, limits, share)
            for share in SHARES
        }
        residual = {}
        for field in ("requested_compute_remaining", "charged_compute_remaining"):
            by_share = {}
            for share in SHARES:
                values = [
                    min(
                        capacity(limits["compute_units"], limits["entry_bytes"], shape, limits, share),
                        capacity(row[field], row["entry_bytes_remaining"], shape, limits),
                    )
                    for row in blocks
                ]
                by_share[str(share)] = quantiles(values)
            residual[field] = by_share
        models[name] = {"shape": shape, "dedicated_quota_registrations": quota, "after_aggregate_registrations": residual}
    return {
        "schema_version": 1,
        "kind": "offline_migration_campaign_capacity_envelope",
        "limits": limits,
        "registration_shape_source": "scripts/migration.py",
        "frozen_input": {
            "fee_rows": int(len(sample.slot)),
            "nearly_full_blocks": len(blocks),
            "nearly_full_transactions": int(len(selected.block)),
            "account_rows": rows,
            "fee_file": "replay/fees.csv.gz",
            "account_file": "replay/inclusion.csv.gz",
            "entry_overhead_bytes": ENTRY_OVERHEAD,
        },
        "shares_percent": list(SHARES),
        "sampled_block_residuals": {
            key: quantiles([row[key] for row in blocks])
            for key in (
                "requested_compute_remaining",
                "charged_compute_remaining",
                "entry_bytes_remaining",
            )
        },
        "interpretation": {
            "dedicated_quota": "Integer registrations fitting in an independent compute-and-entry-byte fraction of one block.",
            "after_aggregate": "Arithmetic registrations that fit after the frozen aggregate transaction totals, capped by the requested quota. Requested and charged compute are separate bounds.",
            "does_not_estimate": [
                "active wallets or campaign participation",
                "fees, rank, arrival, inclusion, or transaction delay",
                "lock conflicts, bundles, tips, or later blocks",
                "token-account movement, user completion, or chain-wide duration",
            ],
        },
        "models": models,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="write the deterministic saved envelope")
    args = parser.parse_args()
    result = build()
    encoded = json.dumps(result, indent=2) + "\n"
    if args.write:
        FILE.write_text(encoded)
        print(f"wrote {FILE.relative_to(ROOT)}")
    elif FILE.read_text() != encoded:
        raise SystemExit("data/migration-envelope.json does not match frozen inputs. Run scripts/migration_envelope.py --write.")
    else:
        print(f"verified {result['frozen_input']['nearly_full_transactions']:,} frozen transactions")


if __name__ == "__main__":
    main()
