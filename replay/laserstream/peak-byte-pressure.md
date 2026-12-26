# Sustained modeled byte pressure

This offline analysis ranks complete 15-minute observed windows from a fixed,
four-hour aggregate journal interval. It uses no provider credentials and never
requests a block. It reports modeled transaction-byte exclusions under the
existing 5 MiB entry budget and observed execution CU as separate fields.

The fixed interval begins at 19:53 UTC on December 26, 2026 and ends before
23:53 UTC. It requires all 240 minute bins, zero missing compute telemetry and
at least 4,000 observed blocks per 15-minute window. A missing minute, duplicate
slot or missing compute value stops the analysis.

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
