# Validator Storage Capture Protocol v1

The protocol pairs two anonymous `solpq-validator-io` reports. It makes a future storage study reproducible without publishing validator identity, hostnames, device names, mounts, endpoints, account identifiers, or raw logs.

## Capture files

Each JSON capture uses `kind: "solpq-validator-storage-capture"` and records an immutable client build, Linux kernel, storage topology category, fixed sampling policy, slot boundaries, workload and the collector report. `operatorAttestation` must be `true`.

Use `baseline` for a normal-load capture. The second capture uses `replay`, `catchup`, `snapshot-restore` or `controlled-stress`. Comparisons require equal evidence state, client, OS, topology, sampling policy and adapter revision. UTC and slot ranges are half-open, so a second capture may begin exactly at the first capture's end.

```sh
python3 scripts/validator_capture.py validator-capture-baseline.json validator-capture-replay.json > comparison.json
python3 scripts/validator_capture.py --fixture
```

The built-in fixture is synthetic. It proves schema and arithmetic only. `operatorAttestation: true` means the operator confirms the local file came from the stated collection protocol and excludes host identity, device names, mounts, endpoints and raw logs. It does not certify performance or establish a causal claim.

## Prepare a pair

Save each local manifest as `validator-capture-baseline.json` or `validator-capture-replay.json`. Replace the entire report object below with the collector JSON. Record actual slot boundaries, kernel, client and adapter versions. A version must be a release such as `v2.1.0` or a full 40-character lowercase commit hash. Omit the adapter for captures without operational metrics or latency histograms.

By attesting to a pair, confirm both runs used the same host, device mapping and storage configuration. Keep sampling settings identical. The collector takes one initial reading, so 300 samples produce 299 intervals. Elapsed time must agree with the requested duration and UTC span within 1% or 10 ms, whichever is larger.

## Manifest template

```json
{
  "schemaVersion": 1,
  "kind": "solpq-validator-storage-capture",
  "evidence": "measured",
  "operatorAttestation": true,
  "client": {"name": "agave", "build": "v2.1.0"},
  "os": {"family": "Linux", "kernel": "6.8"},
  "storageTopology": {"ledger": "dedicated-block-device"},
  "sampling": {"intervalSeconds": 1, "samples": 300},
  "workload": "baseline",
  "slotStart": 1,
  "slotEnd": 2,
  "report": {"kind": "solpq-validator-io"},
  "adapter": {"id": "example-exporter", "revision": "1.0.0"}
}
```

The topology keys must exactly match the collector report's device roles. `shared` can only be `shared-logical-volume`. Measured captures with any operational metric require a public, versioned adapter. Treat operation histograms as adapter data too. Add an automatic adapter only after inspecting a version-pinned validator build and its documented metric semantics.

Only share the generated comparison. Keep both input manifests private, including software versions and adapter names. Measured evidence relies on the operator’s attestation.

## Interpretation

Deltas subtract the baseline from the second run. Queue depth and busy time refer to the dedicated ledger device, and busy time changes are percentage points. The comparison only reports deltas that are available in both captures. A shared drive remains whole-device activity. Block-device bytes do not establish controller or NAND writes, application attribution, physical storage demand, true request latency, or causal PQ effects. Publish a measured result only after two valid captures have been checked with this protocol.
