# Fee-order sensitivity

The constrained fee replay preserves original transaction order. This companion
tool measures how the 8 KiB versus 12 KiB comparison changes if that per-block
order is changed. It is an offline sensitivity check over the same frozen 113
selected blocks and 133,024 non-vote rows. It never calls an RPC endpoint.

The tool accepts a local directory containing the saved, private per-slot fee
rows and the public `fee-stress.json` report. It first reconciles all 904
observed-order pairs, which are 113 slots times four adoption cohorts times two
caps. A mismatch in slot identity, row count, or packed count or leader proxy
stops the run.

```sh
python3 scripts/fee_order_sensitivity.py \
  --input-dir /path/to/frozen-fee-stress-v1 \
  --reference public/fee-stress.json \
  --output /tmp/fee-order-sensitivity.json
```

For the frozen study, `packedDelta` is the 12 KiB packed count less the 8 KiB
packed count and `leaderLamportsDelta` uses the same modeled leader-fee proxy as
the main replay. The observed-order results must reproduce the published
values. Two deliberately synthetic controls then reorder each block.

- `leader-proxy-descending` sorts by modeled leader fee proxy descending. The
  sort is stable, so equal proxies remain in their observed order.
- `reverse` reverses observed order.

The controls do not model an actual leader, scheduler, auction, priority queue
or Jito tip flow. They omit account locks, account-data costs, verification
costs, votes and dynamic fee bidding. Their role is to bound sensitivity to one
assumption in the replay, not to predict realized revenue or throughput.

The raw provider responses remain local. Do not commit the input directory or
the generated output.
