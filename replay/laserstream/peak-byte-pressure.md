# Sustained modeled byte pressure

This offline analysis ranks complete 15-minute observed windows from a fixed,
four-hour aggregate journal interval. It uses no provider credentials and never
requests a block. It reports modeled transaction-byte exclusions under the
existing 5 MiB entry budget and observed execution CU as separate fields.

The fixed interval begins at 19:53 UTC on December 26, 2026 and ends before
23:53 UTC. It requires all 240 minute bins, zero missing compute telemetry and
at least 4,000 observed blocks per 15-minute window. A missing minute or duplicate
slot stops the analysis. Windows with missing compute values are excluded.

```sh
python3 scripts/peak_byte_pressure.py \
  --db /path/to/mainnet.sqlite \
  --output /tmp/peak-byte-pressure.json
```

The score is the full-conversion model's `byteLimited12` total. The threshold is
the nearest-rank 95th percentile across eligible windows. Every reported window
includes its exact UTC bounds, block and transaction counts, observed execution
CU proxy, modeled byte and CU exclusions, and packed-count change at 10%, 25%,
50% and 100% conversion.

This is a sustained modeled byte-pressure study. Execution CU excludes scheduler,
account-data, verification and timing costs. Neither the modeled exclusions nor
the packed counts establish observed leader packing, compute congestion, realized
throughput or network-wide behavior.


## What the four-hour sample showed

Of 226 overlapping windows, 12 met or exceeded the 95th percentile of 5,994
modeled byte exclusions. They share blocks and cannot be counted as separate
congestion events. The highest total occurred from 21:05 to 21:20 UTC, with
4,171 observed blocks and 2,097,524 measured non-vote transactions. Nine of
the 15 minutes contained at least one modeled byte exclusion at full conversion.

| Conversion | 12 KiB byte exclusions | 12 KiB CU exclusions | Change packed, 12 KiB minus 8 KiB |
|---:|---:|---:|---:|
| 10% | 0 | 0 | +3,838 |
| 25% | 0 | 0 | +9,607 |
| 50% | 0 | 0 | +19,089 |
| 100% | 6,849 | 0 | +37,438 |

These totals include every observed block in the window. The [fee replay](https://solpq.xyz/research/#fee-stress)
examines only 113 selected constrained blocks over a different interval. The
two comparisons answer different questions. Seeing every minute in this
journal does not establish that it captured every finalized block.

## How often did the larger cap pack fewer transactions?

The [block distribution](fixtures/packing-distribution.json) partitions the same
four hours into 16 consecutive 15-minute intervals starting at 19:53 UTC.
Each of the 66,551 observed blocks contributes once. The sample contains
28,995,178 measured non-vote transactions.

| Conversion | Blocks packing more | Same | Fewer | Gross gain | Gross loss | Net change |
|---:|---:|---:|---:|---:|---:|---:|
| 10% | 39,893 | 26,658 | 0 | 64,117 | 0 | +64,117 |
| 25% | 59,071 | 7,480 | 0 | 160,219 | 0 | +160,219 |
| 50% | 65,437 | 1,113 | 1 | 320,585 | 16 | +320,569 |
| 100% | 66,337 | 48 | 166 | 639,055 | 1,554 | +637,501 |

At full conversion, 12 KiB packed more transactions than 8 KiB in every
interval. Within those intervals, 166 blocks (0.25%) packed fewer.
A larger eligible transaction can leave less room for subsequent entries
under the same block budget. Gross loss sums the count deficits in those
blocks. It does not measure dropped transactions on mainnet.

```sh
python3 scripts/peak_byte_pressure.py --distribution \
  --db /path/to/mainnet.sqlite --output /tmp/packing-distribution.json
```

This mode stops if any interval lacks a minute, falls below 4,000 observed
blocks or has missing compute telemetry. For longer journals, set
`--start` to a whole UTC minute and `--minutes` to a positive multiple of 15.
The public chart permits checking interval totals at matching starts.
Reproducing the block-level split requires the original journal.

Helius provided complimentary infrastructure access for this research.
SolPQ independently chose the methodology, ran the benchmarks and analyzed the results.
