# Solana Post-Quantum Readiness Index

[![Verify scanner decisions](https://github.com/vardekxyz/solana-pq-readiness/actions/workflows/verify-scanners.yml/badge.svg?branch=main)](https://github.com/vardekxyz/solana-pq-readiness/actions/workflows/verify-scanners.yml)

[Dashboard](https://solpq.xyz/) · [Interop](https://solpq.xyz/interop/) · [Roadmap](https://solpq.xyz/roadmap/) · [Developer guide](https://solpq.xyz/developers/) · [JSON feed](https://solpq.xyz/data.json) · [Decision summary](https://solpq.xyz/readiness.json) · [Audit summary](AUDIT_SUMMARY.md) · [Contributing](#contributing)

SolPQ helps Solana maintainers find code that may need to change for post-quantum transactions. It covers validators, RPC and data services, wallets, SDKs and programs. Each report links source findings to a Git commit and lists any V2 parser tests by package version. The scanner uses Solana Edgenet `5.0.0-alpha.2` as its baseline.

**Track 1 source checks can earn at most 50/100.** A Track 1 score of 100 requires evidence across all measured checks. That means all five source checks pass (including PQ primitives without 64-byte signature sizes), V2 8 KiB fixtures pass, 12 KiB wire probes pass without an 8 KiB cap, and verified end-to-end post-quantum signing/verification runtime tests pass in a stable release.

## What the site covers

| Page | What it answers |
| --- | --- |
| [Index](https://solpq.xyz/) | Which release to use, which capability is active, what still blocks a flow, and which projects read V2 |
| [Roadmap](https://solpq.xyz/roadmap/) | Which upgrades are live, which are planned, and what users, wallets, programs and validators should do |
| [Transactions](https://solpq.xyz/transactions/) | How large a mainnet transaction becomes as V2, and which SDK releases can read it |
| [Ecosystem](https://solpq.xyz/ecosystem/) | How far validator clients, wallets and custody providers are, and which mainnet programs are exposed |
| [Research](https://solpq.xyz/research/) | What post-quantum signatures cost in block space, fees, storage and migration time |
| [Infrastructure Lab](https://solpq.xyz/research/infrastructure/) | How packed ledger demand changes at 8 and 12 KiB, and how to inspect [validator disk I/O](docs/validator-io.md) locally. |
| [Constellation](https://solpq.xyz/constellation/) | How ready client code is for multiple block proposers, scored separately |
| [Sync](https://solpq.xyz/sync/) | Which evidence changed, who should retest a dependency and how to replay a finalized V2 transfer |
| [Developers](https://solpq.xyz/developers/) | How to raise a score and run the checks locally or in CI |

### Validator storage

The [demand feed](https://solpq.xyz/validator-demand.json) summarizes two frozen four-hour LaserStream samples. To reproduce it with a local journal covering both samples, run `python3 scripts/validator_demand.py /path/to/mainnet.sqlite > demand.json` and compare with `data/validator-demand.json`. The generator checks each 15-minute window against the frozen packing fixtures. Its byte counts exclude physical storage overhead. The [benchmark runbook](docs/validator-bench.md) covers scratch I/O, Agave signature checks, offline replay and read-only [validator telemetry](docs/validator-io.md) on Linux.

The [three-hour follow-up](https://solpq.xyz/validator-followup.json) starts at the end of the first sample. Run the same command with `--followup` before the output redirection to reproduce it. Compare mean packed bytes per observed block across these unequal windows. The percentage change within each sample divides the additional bytes at 12 KiB by packed bytes at 8 KiB.

### Durable-nonce wire buffers

[Nonce buffer fixture](https://solpq.xyz/nonce-buffer.json) measures three synthetic TxV2 message and signed-wire shapes. It compares a recent-hash transfer with a durable-nonce transfer where the fee payer is the nonce authority and another with a separate ML-DSA-44 authority. The fixture uses ephemeral in-memory keys and does not contact a validator. It verifies serializing, signing, parsing and typed-signature verification. It measures buffer bytes only. It does not establish durable-nonce execution, hardware-wallet memory, clear-signing support or device compatibility. The durable-nonce instruction ordering follows the [Solana durable nonce guide](https://solana.com/developers/guides/advanced/introduction-to-durable-nonces). Regenerate it with `tsx replay/nonce-buffer-cli.ts`.

[Kit lifetime replay](https://solpq.xyz/nonce-reader.json) replays selected Kit calls from the pinned LI.FI reader on freshly generated synthetic wires. Experimental Kit recovered a recent blockhash for the 3,890-byte control and a nonce for both authority layouts (3,965 and 7,731 bytes). All three round-tripped exactly. To reproduce it after installing the root dependencies, run `npm ci --ignore-scripts --prefix compat/js` and `pnpm -s nonce:reader --check`. A fourth case signs the fee-payer nonce message through SolPQ’s in-memory reference wallet, verifies the typed signature and compares the wallet transaction ID with Kit’s lookup ID. In a fifth case, separate reference wallets sign as fee payer and nonce authority. The partial transaction fails verification. After the second signature, both verify and the first signature remains unchanged.

Four mixed cases swap the Ed25519 and ML-DSA-44 fee payer and nonce authority and run both signing orders. All four produced 4,062-byte wires, compared with 7,731 bytes for two ML-DSA-44 signers. Each role assignment kept the same transaction ID across signing orders. Kit recognized a nonce and matched the signed bytes and transaction ID. No external wallet or validator participates. The check verifies the five source hashes and compares results across fresh signatures. Pass `--source-dir` with local copies for offline use.


## Quick start

With Git and Python 3.11 or newer, read a bundled report without installing packages or connecting a wallet.

```sh
git clone https://github.com/vardekxyz/solana-pq-readiness.git
cd solana-pq-readiness
python3 solpq.py report anza-xyz/agave
```

For many bundled reports in one agent call, use `--batch --json`. The output is
one JSON array in the order supplied.

```sh
python3 solpq.py report --batch --json anza-xyz/agave anza-xyz/kit
```

### Run with uvx (no clone)

With [uv](https://docs.astral.sh/uv/) and Git, run `solpq` directly from GitHub without cloning this repository (zero runtime dependencies):

```sh
uvx --from git+https://github.com/vardekxyz/solana-pq-readiness solpq report anza-xyz/agave
uvx --from git+https://github.com/vardekxyz/solana-pq-readiness solpq check . --repo owner/repo --base HEAD --json
```

Or install into a Python 3.11+ environment with `pip install git+https://github.com/vardekxyz/solana-pq-readiness`.

Look for the scanned commit, published score and V2 status. If the status is `UNTESTED`, the index has no comparable runtime result for that repository. The `no_reader` or `untested_reason` field says why.

| I want to… | Start here |
| --- | --- |
| Check a patch before opening a PR | [Compare a working tree with its base](#check-your-branch) |
| Run the Next.js dashboard | [Local development](#local-development) |
| Understand a score | [Scoring rules](#how-readiness-is-scored) and [Lean verification](#verify-the-published-scores) |
| Reproduce a finding | [Replay the pinned checkout](#reproduce-a-source-check) |
| Check the 12 KiB target | [Signed SDK probes](#test-the-12-kib-target) and [size simulator](https://solpq.xyz/transactions/#simulator) |
| Inspect transaction measurements | [Transaction tests](https://solpq.xyz/transactions/) and [data sources](#data-and-reports) |
| Integrate the CLI into CI | [Agent and maintainer guide](AGENTS.md) |

## Reading the decision dashboard

[Readiness JSON](https://solpq.xyz/readiness.json) uses `schemaVersion: 1`. Its snapshot date identifies the repository index. Check each observation date and cluster before using a result. A reader row identifies the scanned revision and, where available, the tested build. An offline reader pass covers the named fixtures only. A missing recent RPC status leaves fresh confirmation unknown.

`readers.coverage` counts current direct tests among eligible readers. `success` divides passes by direct tests and `verified` divides passes by eligible readers. Empty denominators display “No data”. `withoutTest.members` includes transaction projects with no reader. `blocked.members` includes eligible direct failures and dependency blockers. A project can appear in both groups. Use [the retest queue](https://solpq.xyz/interop/#retest-queue) for exact versions and reproducible commands.

For reader and software compatibility tests, the dashboard uses a 30-day window ending at the later of the index snapshot and the saved SDK channel observation. Both endpoints count. The export records the cutoff reference and window in `provenance.freshness`. Missing, invalid or future test dates give no current result. Older observations remain visible as stale. For a build with several fixtures, the oldest effective fixture date applies. A selective retest updates only the rows it replaces.

Kit and web3.js releases also need a current matching registry tag. The web3.js 1.x SDK test must match the compatibility suite pin. Downstream 1.x readers must match their own project pins. Missing registry entries or expected tags make the affected results stale. Dependency versions describe the exact downstream lock, and source builds retain their own pins. These rules apply to the dashboard rates. Published scores and dated historical observations stay unchanged.

The static build derives this summary from the existing snapshot, protocol observations and saved compatibility results. The [repository index](https://solpq.xyz/#repositories), [scoring rules](https://solpq.xyz/#scoring) and independent [Constellation index](https://solpq.xyz/constellation/) retain their original ordering and scoring.

## Contributing

For web changes, follow the [SolPQ interface guide](DESIGN.md) and reuse the shared tokens in `app/tokens.css`.

To raise a score, follow the steps in the repository’s report or the [developer guide](https://solpq.xyz/developers/#raise-your-score), then [ask for a new score](https://github.com/vardekxyz/solana-pq-readiness/issues/new?template=rescore.yml).

For a questionable score, [open an issue](https://github.com/vardekxyz/solana-pq-readiness/issues/new) with the report URL, scanned commit, check name and a link to the relevant source lines. For a runtime discrepancy, include the package version, fixture and observed result. Remove credentials and private paths from logs.

For a code change, fork the repository, create a branch and open a pull request against `main`. Describe the behavior before and after the change and list the checks you ran. Small reproductions are especially useful for scanner false positives.

| Change | Files and checks |
| --- | --- |
| CLI | Edit [solpq.py](solpq.py) and run `python3 -m unittest tests.test_cli`. |
| Scanner or scoring | Add a regression case in [tests/](tests/), update the matching [Lean rules](verification/) and [verify both snapshots](#verify-the-published-scores). |
| Dashboard | Edit [app/](app/) or [lib/](lib/), then run the [web checks](#local-development). |
| Runtime compatibility | Include the tested version and fixture in [compat/](compat/). Follow the [refresh procedure](#data-and-reports) when changing recorded outcomes. |

Keep local experiments in `.scratch/`. Commit any fixtures and lockfile changes your patch needs. A documentation or UI change can use the existing snapshots.

## How readiness is scored

[Read the 8 and 12 KiB score review and performance test plan](PQ_PERFORMANCE.md). The wire check flags limits of 1,232 and 4,096 bytes. Validators receive partial credit when size handling and an unresolved cap appear together.

**Track 2 programs and tools** have `source_only: true`. Each check earns 20, 10 or 0 points, for a maximum of 100. A failure in off-curve handling, wire limits or signature assumptions caps the total at 60.

**Track 1 transaction-handling projects** can earn 50 source points and 50 runtime points. Projects that handle transactions without a reader stay on Track 1 when marked `tx_lifecycle` and can earn at most 50.

The scanner checks off-curve account handling, transaction size limits, signature formats, TxV2 compute budgets and priority fees, and SDK compatibility.

On Track 1, the five source checks contribute **up to 50 points** (`source_points = source_score // 2`). A pass contributes 10, partial evidence 5 and a failure 0. Full credit on the signature check requires post-quantum signature support without hardcoded 64-byte signature sizes; absence of classical Ed25519 coupling without PQ support earns partial credit (5 points). The CLI and JSON preserve the raw source subtotal out of 100 for branch comparisons.

**Track 1 runtime checks can add 50 points (20 + 10 + 20)**
- **20 points (`runtime_points`)** require a complete V2 8 KiB test pass. For versioned SDKs, the highest stable version tested counts. A [project reader](compat/projects.json) can instead be built from pinned source. Explorer tested its own parser and the Agave Edgenet fork tested a dependency pinned by Cargo.lock. Neither pass establishes stable release support. For these two readers, `runtime_evidence.tested_repo` and `tested_sha` identify the tested code separately from the scanned project’s `repo` and `head_sha`. The [runtime check](verification/runtime.py) evaluates each mapped parser, using the [saved outcomes](compat/results.json) and [valid V2 fixtures](compat/wires.json). It never combines results from different builds. The [suite manifest](compat/runtime-suite.json) pins every mapped build and the SHA-256 digest of each decoded V2 fixture. A missing build, changed wire, unknown fixture or duplicate result stops the refresh. When updating a probe, review the new build and wire IDs against the lockfiles and original transaction bytes before updating the manifest. Run `python3 compat/run.py --check` to reproduce the saved results.
- **10 points (`kib12_points`)** require both a V2 8 KiB pass and passing 12 KiB (12,288 B) wire probes without an 8 KiB cap (for example, `apfitzge/agave` refuses transactions above 8,192 B in `transaction_limits.rs` and earns 0/10, while `solana-foundation/explorer` earns 10/10).
- **20 points (`pq_runtime_points`)** require both a V2 8 KiB pass and verified end-to-end post-quantum signing/verification runtime tests in a stable release. No repository has earned these 20 points yet.

| V2 status | Evidence | Overall score |
| --- | --- | --- |
| PASSED | The selected build passed every 8 KiB V2 fixture | Source points (/50) + 20 (+ 10 if 12 KiB passed without cap + 20 if PQ runtime passed) |
| PARTIAL | The build read at least one fixture but did not pass the full suite | Source points (/50) |
| FAILED | The build read none of the fixtures | Source points, capped at 30 |
| UNTESTED, with `library_test` | The library that handles its transactions read none of the fixtures | Source points, capped at 30 |
| UNTESTED, with `no_reader` | No transaction reader to test | Up to 50 on Track 1 or 100 on Track 2, grade `SOURCE`, excluded from the tested reader average |
| UNTESTED | No comparable test yet | Source points (/50) |

SDK probes require an exact byte round trip. The Firedancer, Harmonic, FireBAM and Ledger probes test their source-built parsers. Agave SDK is tested through its published `agave-transaction-view` crate. Validator parsers only read, so they have no round trip to check. A decode-only result earns no runtime points. Experimental builds, transitive dependency lists, stream conversions and unrelated benchmarks earn no points. [compat/no-reader.json](compat/no-reader.json) lists repositories where we found no shipped code that decodes a raw transaction, with the commit we read. The site shows them as “No transaction reader” and the feed adds `no_reader`. [compat/untested.json](compat/untested.json) gives the reason for every other untested repository, and the feed adds `untested_reason`. Some of those projects rely on a library to read transactions. We run that library version on the same fixtures, and the feed adds `library_test`. If it reads no V2 fixture, the site answers No and the score is capped at 30. A library that reads V2 would earn no points, because the project’s own code did not run. Both apply only to the commit we read. Untested means the index lacks evidence, and does not imply a failed test. A tested build can differ from the scanned commit.

Some projects are tested through the function they use to decode raw transaction bytes. [compat/projects.json](compat/projects.json) names each function and its build. The code must ship with the project and turn raw bytes into a transaction. If it takes the bytes from a server or a wallet, [compat/callers](compat/callers/probe.mjs) supplies the saved transactions through a local stand-in. The function must decode the legacy and v0 controls, which shows that the test reaches the decoder. BitGo’s function refuses v0, so legacy is its only control. We leave out functions that would never receive V2, such as v1-only helpers, private methods, requests that cap the transaction version and wallet SDKs that only decode their caller’s own signed transaction. Some functions decode without returning the transaction. They can fail but cannot earn a pass. Validators are tested with the exact `agave-transaction-view` version in their lockfile. `apfitzge/agave` earns its 20 V2 runtime points because the index follows that Edgenet branch and the branch patches its parser to read V2 (it earns 0/10 for 12 KiB because the validator still refuses transactions above 8,192 B). The manifest pins the source file or lock entry of every reader. A refresh stops if the scanned commit carries a different one, and saved results are rejected after a pin changes until `compat/run.py` runs again.

Readiness is broad (80-100), moderate (50-79), limited (25-49) or minimal (0-24). Every repository has `max_score = 100`. Repositories with no transaction reader get the grade `SOURCE` and are left out of the average. On Track 1, these projects show “Source strong” at 40 or more points with no failed checks and “Source partial” otherwise. On Track 2, a perfect score earns “PQ-native source.” Scores of 80 or 90 with no failures earn “Source clean.” All other Track 2 results show “Source issues.” The feed exposes `source_score` (raw), `source_points`, `runtime_points`, `kib12_points`, `pq_runtime_points`, `runtime_status`, `score`, `max_score` and `grade`. Tested rows include `runtime_evidence` with the selected version, date and fixture counts. Each `outcomes` entry includes the transaction ID, byte length and result. The optional `experimental` list shows how preview versions performed on the same fixtures. Use `python3 solpq.py report anza-xyz/kit` to compare builds. Failed rows retain `v2_failure` for existing consumers.

## Check your branch

Use Python 3.11+ and Git from this repository. The [developer guide](https://solpq.xyz/developers/) generates project-specific commands. [AGENTS.md](AGENTS.md) covers the JSON fields, CI setup and review checklist.

```sh
python3 solpq.py report anza-xyz/agave
python3 solpq.py check ../agave --repo anza-xyz/agave --base HEAD
python3 solpq.py check ../agave --repo anza-xyz/agave --base origin/main --fail-on-regression --json
```

Use a full target checkout. Replace `origin/main` with the actual base ref or commit available locally. The first command reads the bundled report. The next two compare source checks against the working tree, including non-ignored new files. A point loss on any individual check triggers exit 1 with the gate enabled. Exit 2 means the scan failed. Local checks leave both repositories unchanged and compare only source subtotals. Add `--lean` to cross-check the local scan after installing Lean.

From a repository report, open **How to test this check** to compare your checkout with the published commit for that index. The PQ and Constellation scans can use different commits. The command needs that commit in local Git history. For a pull request, use the actual PR base instead.

To let coding agents run these checks in your own repository, copy the [AGENTS.md block](https://solpq.xyz/#add-to-your-repo).

To run this gate on every pull request, [generate a workflow](https://solpq.xyz/developers/#ci-check) for the upstream repository and index. For an unlisted project, select **Use an unlisted repository**, enter `owner/repo` or paste a GitHub repository URL, then choose **Post-quantum**, **Constellation** or **Both indexes**. The [dual-index workflow](https://solpq.xyz/developers/?ci=both#ci-check) uses a GitHub Actions matrix to run both checks independently. A regression in one does not cancel the other. The scanner applies generic rules without adding the project to the public index. Commit the downloaded file as `.github/workflows/solpq.yml`. The [generic PQ workflow](public/solpq.yml) uses the current repository name. To find shared dependencies worth fixing, see [Top unblockers](https://solpq.xyz/developers/#top-unblockers).

Open the workflow run’s **Summary** tab to see each index’s source score, comparison commits and changes by check. Checks that lost points appear first, even when the total improved. The summary omits file paths and source excerpts. Open a check name in the summary or the SARIF rule’s help link for [review guidance and a read-only agent prompt](https://solpq.xyz/developers/#check-guidance). Use the check key to find evidence in the JSON log or SARIF file. To get summaries in an older workflow, regenerate it or update the scanner pin and add `--github-summary` to `solpq check`. The flag appends to `GITHUB_STEP_SUMMARY` without changing the scanner’s output or exit code.

For an existing pull request workflow, pin the [composite GitHub Action](action.yml) to a commit SHA.

```yaml
# Use actions/checkout with fetch-depth: 2 when comparing against HEAD^1.
- uses: vardekxyz/solana-pq-readiness@<pinned-sha>
  with:
    base: HEAD^1
    sarif-file: solpq.sarif
```

Pass `--sarif` to `solpq.py check` to emit SARIF 2.1.0 directly to stdout (mutually exclusive with `--json`, preserving `--fail-on-regression` exit code 1 semantics).

Run `python3 compat/run.py --list-probes` to see the available probes. Use `python3 compat/run.py --repo solana-foundation/explorer` to refresh Explorer’s reader and size measurements. The shared probe runs all its readers, but only Explorer’s rows are replaced. Use `--only apps` to refresh the entire group. Package and carrier requests refresh the corresponding shared probes.

In `compat/results.json`, rows from selective runs carry their own UTC `tested_at`. Other rows inherit the suite timestamp, which stays fixed until a full run. Each reader’s fixtures and size probes must agree on the date. A full `python3 compat/run.py --check` compares pinned builds and results independently of timestamps.

## Which branches and releases count?

The scanner scores one commit per repository. It follows the GitHub default branch unless the index pins a different branch. Each report names the branch and commit. Runtime tests use pinned releases, which may differ from that commit.

Run `python3 scripts/upstream.py` with an authenticated GitHub CLI to check public branch names, open PR titles and head names, and open issue titles. Add `--repo anza-xyz/kit` to check one project. The command paginates through each list and reports topic matches, counts and branch drift. It does not read discussion bodies, execute branch code or change scores. The separate PR history covers selected work and can include closed PRs.

### Verify a scheduled revision receipt

From a checkout with the scanner dependencies and an authenticated GitHub CLI, run
`python3 -m scripts.verify_revisions RUN_ID` with the numeric ID of a completed scheduled
`Rescan repositories` run on main. The command checks the seven-day `rescan` artifact digest
and compares each `revisions.json` entry with the input scoreboard at that run’s commit.
It makes four read-only GitHub requests on success and prints aggregate counts without branch names.

A valid receipt can include failed or unavailable lookups, even when the workflow failed later.
Check the workflow conclusion and unknown counts separately. Different commits do not establish
ancestry, a change in behavior or a release. This check never contacts tracked repositories.

### Branch evidence

The existing daily 05:17 UTC rescan and manual runs on main also produce a seven-day `branch-evidence` workflow artifact. Run `python3 scripts/branch_evidence.py /tmp/branches.json` locally. Keep the output outside the checkout. The next run uses the same file as a cache. A cold scan transfers shallow Git objects for the whole index and can take substantial bandwidth. The default budget is 75 minutes.

Every run reads the current scoreboard, requests the full public Git heads namespace (no page cutoff), and records each repository’s default branch, observation time, indexed SHA and branch-to-commit map. Join `repos[slug].refs[branch]` to `heads[sha]`. Each hit gives the first matching path and line for a signal. To inspect it, open `https://github.com/<slug>/blob/<sha>/<path>#L<line>`. Names flagged by the public privacy check appear as `~redacted-` plus the SHA-256 digest of the name. A moved branch uses its new SHA. Deleted refs leave the map. Only complete results at identical commits under the same scanner revision can be reused.

These are lexical leads for follow-up, including tests and comments. A dependency declaration does not prove use. A default branch does not establish a release. This job never builds upstream code, changes scores, or promotes results to released support. See [the file list and patterns](scripts/branch_evidence.py) for exact scope. Generated and vendor directories listed there, submodules, links and unrelated extensions are outside scope. The scanner records vendored package-manager executables named `.yarn/releases/yarn-X.Y.Z.cjs` separately in `excluded_yarn_tools` at any nesting depth. Only files matching both the pinned Yarn filename and the Git blob ID of the official distribution are excluded. Modified files, unknown versions and other files under `.yarn` retain the normal eligibility rules. The shallow fetch filters at 2 MiB. For omitted eligible source and manifests the scanner requests up to 64 exact Git objects in one additional batch per repository, with up to 40 batches per run. It inspects up to 64 MiB per recovered file, 512 MiB per repository and 2 GiB per run. These are decoded read limits, not transfer estimates. Recovery shares the overall deadline and disk reserve. Unavailable, over-budget, binary and LFS pointer paths remain in `missing`. Treat zero eligible files, unknown defaults, errors, absent head records and nonempty missing lists as incomplete coverage. An inaccessible repository has an unknown number of refs.


The Jito packet codec and Wallet Standard bridge tests use signed bytes without broadcasting. The bridge’s local adapter returns its input unchanged. The Solana Pay probe uses a local merchant response. It decodes the legacy and v0 controls and then stops at signature verification, so its V2 decode failure counts toward the score. Programs that consume instructions need an execution test with a V2 client. A dependency’s parser result cannot establish that the program works.

## Verify the published scores

Install [Elan](https://lean-lang.org/install/) before refreshing either index or running the Python tests. To check both snapshots without cloning any repositories, run

```sh
elan toolchain install leanprover/lean4:v4.36.0
python3 verification/check.py
```

[Scores.lean](verification/Scores.lean) independently derives all five verdicts from each row’s `scanner_inputs`. The PQ scanner records flags and counts. Constellation records the distinct combinations of matches in individual code blocks. A price in one block and a limit in another cannot earn full credit together. Lean recounts the per-fixture results, checks the points, total and grade and proves that a perfect 100/100 PQ score requires a perfect source subtotal (including PQ primitives without 64-byte signature sizes), a complete V2 8 KiB runtime pass, 12 KiB wire support without an 8 KiB cap, and verified end-to-end PQ signing/verification runtime tests.

A proof can compile and still say nothing, if its conditions are impossible or a definition is wrong. So every theorem comes with an example that uses concrete values, and [tests/test_lean_proofs.py](tests/test_lean_proofs.py) puts 72 deliberate mistakes into the scoring rules and parts of the source extraction, one at a time, and checks that Lean rejects each of them. Other mistakes could still go unnoticed there. The replay below compares every row with a second implementation. The proofs cover the scoring rules. They say nothing about whether the rules are the right ones or whether a repository is ready.

### Reproduce a source check

Run either command at the dashboard revision containing the snapshot. You need Git, network access to GitHub and the pinned Lean toolchain with `leanc`.

```sh
python3 -m verification.replay pyth-network/pyth-crosschain
python3 -m verification.replay anza-xyz/agave --index constellation
```

Replay fetches the published commit into a temporary directory, runs both extractors and compares the input digest, recorded matches, evidence, scores and grades with the snapshot. Each `source_check.sha256` hashes a compact, sorted JSON map from relative paths to SHA-256 digests of the original file bytes. The offline check above validates the receipt format and source count. Only a source replay can recompute the digest.

On every fresh scan, [Lean](verification/Source.lean) independently walks the checkout and masks comments and strings. Python compares the selected source paths and masked bytes and checks each evidence snippet against its line. [Constellation](verification/Scopes.lean) compares matches within each code block for all five checks. [PQ](verification/PQ.lean) and [dependency extraction](verification/Dependencies.lean) cover eight of 22 PQ inputs, including signer abstractions, PQ references, compute budgets and SDK dependencies.

These are two implementations of static rules. Both can miss code or agree on a false match. They share Python preprocessing for Rust test blocks, quoted RPC methods, ML-DSA code that signs something other than transactions, such as validator votes or API requests, legacy compute budget calls that are renamed or wrapped onto a new line, and Go calls, which are rewritten to their TypeScript names. Fourteen PQ inputs still rely on Python, including off-curve handling, wire limits and transaction headers. The checks cannot establish runtime compatibility. Switchboard’s two archived rows at `2121341f` predate source receipts. The verifier pins their historical verdicts and checks the arithmetic and grades.

Both scanners and the PR refresh scripts check the staged JSON before replacing a report. A mismatch, timeout or missing Lean installation stops the write. GitHub Actions repeats the checks on pull requests and pushes to `main`.

## Constellation readiness

Use the same CLI for Constellation. Choose a repository from the [index](https://solpq.xyz/constellation/) for a bundled report or scan a local checkout. The report URL points to the Constellation section.

```sh
python3 solpq.py report anza-xyz/kit --index constellation
python3 solpq.py check ../kit --repo anza-xyz/kit --index constellation --base HEAD --lean --fail-on-regression --json
```

A limit set before an estimate earns no adjustment credit. A confirmation check must follow a bundle signal in the same scope. The CLI reports a regression if any check loses points. On the dashboard, select a check and evidence level to export just the matching rows.

The [Constellation index](https://solpq.xyz/constellation/) scores every indexed repository separately against client patterns relevant to the [New Constellation proposal](https://acrux.computer/paper/new-constellation-v1.0.pdf#page=26). It leaves the post-quantum score unchanged. Each check contributes up to 20 points.

| Check | 10 points | 20 points |
| --- | --- | --- |
| Fee efficiency | Sets a priority fee or compute limit | Sets both |
| Dynamic compute | Estimates or reads compute usage | Also sets a limit after the estimate |
| Expiry and retries | References blockhash lifetime or sends with retry controls | Shows both |
| Routing | Sends to multiple leaders | Calls a multi-proposer submission method |
| Bundle handling | Simulates a bundle or observes its status | Also checks transaction confirmation afterward |

The scanner looks for matching source patterns in the same brace-delimited block or at the top level of one file. It skips folders that only answer RPC requests or define their response types. It can miss delegated behavior or match operations on different transactions. A zero means the scanner found no matching evidence. Programs that rely on a wallet for submission may score zero. We found no released Solana SDK with a multi-proposer call on December 23, 2026, so no project earns more than 10 points for routing yet. This rubric measures source coverage, without testing actual delivery, ordering or network support.

Run `python3 constellation.py` to scan every repository in the PQ snapshot. After adding repositories, run `audit.py --missing` first. Repositories that cover many chains are limited to their Solana folders in both indexes and are always cloned, even with `--checkouts`. A confirmed GitHub 404 keeps the previous result with a visible note. To reuse clean Git checkouts stored as `<root>/<owner>/<repo>`, run `python3 constellation.py --checkouts <root>`. A failed run preserves the previous snapshot. The [JSON export](https://solpq.xyz/constellation.json) records the scan time, scanner hash, commit revisions and evidence. Each repository report shows the two snapshots independently.

## Local development

Use Node.js 22 and pnpm 9.15.9 from [package.json](package.json). The site builds from the checked-in snapshot without RPC credentials or GitHub access.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Next.js generates a static export in `out/` with `pnpm build`. Vercel runs the same command and uses its Next.js preset to locate the build manifests and serve the export.

```sh
pnpm typecheck
pnpm exec playwright install chromium --only-shell
pnpm build
pnpm exec playwright test
```

After building, run `pnpm check:pages` to check the sitemap, report inventory, internal links and fragments, then open every exported HTML page and an unknown path in Chromium at 390 and 1440 pixels. One worker logs decoded bytes, local load time, overflow, skip-link focus, resource errors and automated axe accessibility findings for each viewport. Manual keyboard and assistive technology reviews still matter.

Playwright uses Python 3.11+ to serve the static export on port 4189. For the combined Python, build and browser suite, [install Lean](#verify-the-published-scores) and run `pnpm test`. The block replay tests skip when NumPy or Requests is missing. To include them in an isolated environment, run `uv run --no-project --with numpy --with requests pnpm test`. To preview that build, run `python3 -m http.server 3000 --bind 127.0.0.1 --directory out`.

## SolPQ Interop

[Compare the readers and releases](https://solpq.xyz/interop/) or consume [the versioned JSON report](https://solpq.xyz/interop.json). Version 1 contains a payment scenario, the receipt URL, a release matrix, dependency records, an Edgenet deployment snapshot and a link to retest runs. Check `schemaVersion` before importing. A missing test or a stale revision is unknown.

### Reproduce the payment

Use Node 22, Git and stable Rust with Cargo. The first run downloads pinned dependencies and the Explorer parser. The check reads a saved public transfer and needs no wallet or RPC access.

```sh
npm ci --ignore-scripts --prefix compat/apps
npm ci --ignore-scripts --prefix compat/js
node compat/apps/payment.mjs
```

Explorer uses Kit. A Rust transaction reader checks the message and transfer independently. The browser rebuilds the transaction, verifies its signature and reconciles the recorded balances. Finality comes from the saved Edgenet response. The replay makes no claim about current cluster acceptance. After reviewing a fixture or reader change, use `node compat/apps/payment.mjs --record` and review the revisions, message digest, input hashes and toolchain in [the recorded result](data/interop-payment.json).

### Trace a release

Use Python 3.11 or newer. The first two commands refresh public snapshots. The last runs newly published package code in temporary directories, so use a disposable runner without credentials.

```sh
python3 scripts/resolve_dependencies.py --refresh
python3 scripts/validator_deployments.py
python3 scripts/interop_retest.py --package @solana/kit --version 8.7.0 --fail-on-regression --output /tmp/interop-retest.json
```

The [retest queue](https://solpq.xyz/interop/#retest-queue) ranks exact Kit and web3.js lockfile versions by distinct project count. In [Interop JSON](https://solpq.xyz/interop.json), use `retestQueue[].projects` for project commits, lockfile status and retest links. The `retestCoverage` object gives counts, the next unreviewed version link and the batch command. Use `dependencies[].retest.releases` for exact lockfile matches. A null `review` means the release has no reviewed retest. A multi-version project can appear in more than one group. The command runs SDK code, including npm latest and the pinned references. Use an isolated environment without credentials. Check the application separately.

To replay all locked versions, run `python3 scripts/interop_retest.py --locked --fail-on-regression --output /tmp/interop-retest.json` or select **locked** in the manual workflow. Optionally select one package and leave the version blank. Each build runs once alongside the latest and reference builds.

Both collectors accept `--check` for offline validation. The graph covers projects with an indirect library failure and no direct reader test. It checks root pnpm, npm, Yarn and Cargo locks and Go requirements at the indexed commit. A matching version identifies a retest candidate. Multiple versions can belong to different workspaces. Go can select a higher version. Test the application before changing its verdict.

The [daily retest](.github/workflows/interop-retest.yml) checks npm latest for Kit and web3.js, the [pinned references](data/interop-retest-targets.json) and any exact lockfile versions missing from [reviewed results](data/reviewed-retests.json). To reproduce it, run `python3 scripts/interop_retest.py --unreviewed --fail-on-regression --output /tmp/interop-retest.json`. A complete review counts even when every fixture failed. Newly tested versions stay in the daily queue until a maintainer publishes the reviewed artifact.

The scheduled run resolves npm tags for both supported packages. It checks latest, PQ tags, pinned references and experimental builds before unreviewed exact locks. Only explicit PQ and experimental tags inherit the pinned preview expectations. Canary, next, alpha and beta builds retain baseline checks and their own reviewed passes. The lock queue favors versions with more downstream projects, then more single-version locks. The separate `sdk-channels` artifact records registry metadata only. A tag does not establish that its build passed a test.

To refresh the public channel snapshot, download the trusted scheduled run’s `interop-retest` and `sdk-channels` artifacts into a temporary directory. From a reviewed checkout, regenerate the snapshot and compare it with the companion artifact before opening a data PR.

```sh
python3 scripts/export_channels.py --report "$ARTIFACT_DIR/interop-retest.json"
cmp "$ARTIFACT_DIR/sdk-channels.json" data/sdk-channels.json
git diff -- data/sdk-channels.json
```

For manual runs or a `solpq-sdk-release` repository dispatch, select at most one of `version`, `locked: true` or `unreviewed: true`. An exact version requires a package. Artifacts remain available for 30 days. The regression gate flags both a lost pass for the same SDK version (`reviewed_loss`) and a failed fixture that a reference passed (`reference_gap`). An incomplete probe is reported separately. Review the artifact before publishing.

The importer rejects incomplete builds. For a complete run, `baselineGap` identifies fixtures that failed on a build and passed on its baseline in the same run. An older version can trigger the regression gate this way. The web3.js 1.77.4 and 1.87.6 probes pin `rpc-websockets@7.5.1` because newer 7.x packages removed a module path that both versions import. The artifact records the resolved pin in `installPin`.

### Publish reviewed evidence

[Reviewed retests](https://solpq.xyz/interop/#reviewed-retests) report individual SDK outcomes and exact current lockfile matches. [Pulse](https://solpq.xyz/pulse/?category=interop) and the Atom feed update on publication. Verify the workflow run, source commit, package versions and fixture set before importing the downloaded artifact. The importer validates the results offline. It cannot authenticate the supplied run ID or commit.

```sh
pnpm pulse:archive
python3 scripts/publish_retest.py interop-retest.json --run-id "$RUN_ID" --commit "$RUN_HEAD_SHA"
```

Review the changes to `data/reviewed-retests.json`, `data/reviewed-retest-history.json` and `data/pulse-history.json` together. The import keeps the newest observation per SDK version and preserves every reviewed observation in the retest history. These results leave the scored snapshot unchanged.

[Allbridge reader replay](https://solpq.xyz/interop/#allbridge-reader) fetches a single pinned TypeScript file, verifies its SHA-256 and calls its Jupiter swap response method with local quote and swap replies. It checks version and byte equality against the saved transactions. No wallet, swap service or validator is involved. Run `npm ci --ignore-scripts --prefix compat/apps` then `node compat/apps/allbridge.mjs`. Use `--record` only for an intentional evidence refresh after archiving Pulse.

To [compare the Allbridge decoders](https://solpq.xyz/interop/#allbridge-comparison), also run `npm ci --ignore-scripts --prefix compat/js`, then `node compat/apps/allbridge.mjs --compare --json`. The replay checks the locked SDK, the experimental web3.js build with the original reader, and the same build with a V2 decoder change in memory. Only the last run routes wires starting with `0x82` to `await TransactionV2.from(bytes)`. The experiment stops at the returned transaction. It leaves downstream signing, submission and the repository score unchanged. After reviewing a baseline refresh, use `--compare --record` to refresh the separate comparison fixture.

For an offline replay, install the dependencies first and save the [pinned reader](https://raw.githubusercontent.com/allbridge-io/allbridge-core-js-sdk/430762bfa18d748a9b61e2b0cf0bf04301b10c02/src/services/bridge/sol/jupiter-service.ts) locally. Run `node compat/apps/allbridge.mjs --source /path/to/jupiter-service.ts --json`. A missing file or SHA-256 mismatch stops the run. The default download retries temporary failures up to twice. With `--json`, stdout contains the reader revision, SDK version and per-transaction outcomes. Diagnostics go to stderr. Exit code 0 on replay means the outcomes match the snapshot, including any decode failures.

### Squads smart account reader

The [pinned core reader](https://github.com/Squads-Protocol/smart-account-program/blob/339f2e281b068afd6d93cb68930f746f8b0aa192/sdk/smart-account-core/src/fetch.ts#L133-L148) requests transactions through V1. All four saved V2 transactions exceed that request ceiling. The [reader experiment](data/squads-reader.json) checks what happens if the same bytes reach the decoders directly.

| Kit build | Legacy, V0 and V1 decoded | V2 decoded |
| --- | ---: | ---: |
| 8.6.0 | 3/3 | 0/4 |
| 8.7.0-experimental-20261222145545 | 3/3 | 4/4 |

The experimental decoder reached the static account list on all seven fixtures. The RPC request still needs separate work. The probe verifies the upstream file hash and reproduces the two decoder calls locally. It never executes upstream source, contacts an RPC node or attempts account resolution. The result applies to the core Kit reader only. The repository’s web3.js lock belongs to a different SDK path.

```sh
npm ci --ignore-scripts --prefix compat/apps
npm ci --ignore-scripts --prefix compat/js
node --test compat/apps/squads.test.mjs
node compat/apps/squads.mjs --compare --json
```

For offline use, add `--source /path/to/fetch.ts` with the pinned file. Compare the output with `data/squads-reader.json`.

### Compare priority fee rounding with mainnet

[Eight unsigned quotes](data/fee-rounding.json) compare legacy and V0 messages with identical compute budgets. At 200,000 units and one micro-lamport per unit, both mainnet quotes rose by one lamport from the zero-price control. The [pinned calculator](https://github.com/MetaMask/internal-snaps/blob/3758802056f526a5eed1ab40ac40a485fc5ff1e2/packages/solana-wallet-snap/src/core/fees/FeeCalculator.ts) truncates the fractional priority fee to zero. At five micro-lamports per unit, the RPC fee rises one lamport above the control and the pinned priority fee is one lamport. Adding one compute unit raises the RPC quote by another lamport, consistent with [Solana’s rounding rule](https://solana.com/docs/core/fees).

After `npm ci --ignore-scripts --prefix compat/apps`, run `node compat/apps/fee-rounding.mjs --check --json` to check the pinned source and compare formulas. Only the arithmetic comparison is deterministic. Add `--live` for fresh public mainnet quotes with observation slots. The probe never executes wallet code, signs or submits a transaction. These legacy and V0 results cannot establish what a wallet displays or what TxV2 costs.

### MetaMask Solana Snap fee normalization

The [pinned fee normalizer](https://github.com/MetaMask/internal-snaps/blob/3758802056f526a5eed1ab40ac40a485fc5ff1e2/packages/solana-wallet-snap/src/core/fees/normalizers/normalizeCompiledTransactionMessage.ts) accepts legacy and V0 messages. The [saved comparison](data/snap-reader.json) records the first stop for each wire. Kit 8.3.0 stops at transaction decoding for all four V2 fixtures. Experimental Kit decodes them, then the fee normalizer’s version check rejects all four. That check also rejects the V1 fixture with either SDK.

The probe verifies three source hashes and reproduces the decoder calls, version check and program address lookup locally. It does not execute the Snap, estimate fees, sign or submit transactions.

```sh
npm ci --ignore-scripts --prefix compat/libraries
npm ci --ignore-scripts --prefix compat/js
node --test compat/apps/snap.test.mjs
node compat/apps/snap.mjs --compare --json
```

For offline use, add `--source-dir` followed by the directory containing the three pinned TypeScript files listed in `paths`. Agents can read `snapReader` in `/interop.json` and the matching comparison in `/upgrades.json`.

### Replay the LI.FI Solana reader

```sh
npm ci --ignore-scripts --prefix compat/apps
npm ci --ignore-scripts --prefix compat/js
node compat/apps/lifi.mjs --compare --json
```

The replay checks five source files at [lifinance/sdk 5c3823b](https://github.com/lifinance/sdk/tree/5c3823be2ad349f27dc52d501e05dab63f835a2f) against pinned hashes. To run offline after installation, pass `--source-dir` pointing to a directory with those five files under their original basenames. Only the selected Kit operations run locally.

Both builds round-trip legacy, V0 and V1. Kit 8.6.0 fails decoding all four saved V2 wires. Kit 8.7.0-experimental-20261222145545 round-trips all four through 8,192 bytes, recovers blockhash lifetimes and produces 64-character hexadecimal lookup keys. The adapter advertises legacy and V0 only. This experiment leaves wallet selection, signing, submission and confirmation untested. See the [saved results](data/lifi-reader.json) or `lifiReader` in [the interop feed](https://solpq.xyz/interop.json).

### Replay downstream readers

The [downstream matrix](https://solpq.xyz/interop/#downstream) separates byte forwarding, parsing, verification and serialization. Expand a row to see the outcome and date for each wire. The [daily workflow](.github/workflows/downstream.yml) also checks saved boundary and invalid cases where the probe supports them. Release dispatch runs the same pinned probes. To test a different dependency, update its pin in a reviewed change.

```sh
python3 scripts/downstream.py --check
python3 scripts/downstream.py --group node --output /tmp/downstream.json
```

The first command validates the saved cases offline. The second runs the wallet, payment, Helius and provider probes with Node 22 and npm. Other groups are `native` (C and Go), `rust` (Agave and ShredStream) and `stream` (Yellowstone with protobuf). For a single reader suite, run `python3 scripts/downstream.py --probe helius` or copy the command from an expanded [Interop row](https://solpq.xyz/interop/#downstream). Choose either `--probe` or `--group`. Omit both to run all ten probes. Use a clean checkout with no credentials. These commands build third-party readers and leave the published results untouched.

The runner returns 0 when outcomes match the snapshot, including known failures. It returns 1 for changed outcomes in either direction and 2 for incomplete evidence. Download the corresponding group artifact and review the exact fixture differences before updating the index.

## Test the 12 KiB target

[SIMD-0742](https://github.com/solana-foundation/solana-improvement-documents/pull/742) sets an 8,192-byte limit. We model the [roadmap’s 12 KB target](https://solana.com/news/solana-accelerates-post-quantum-roadmap-to-february-including-consensus) as 12,288 bytes. [SIMD-0791](https://github.com/solana-foundation/solana-improvement-documents/pull/791), still open, proposes the same limit for V1 and V2. The [simulator](https://solpq.xyz/transactions/#simulator) shows the space left at both sizes. The default SDK serializer still enforces 8,192 bytes.

Run the [signed wire checks](https://solpq.xyz/transactions/#wire-boundaries) from the project root using Node.js 22, pnpm 9 and Python 3.11+. Once the packages are installed the probe runs offline.

```sh
pnpm install --frozen-lockfile
npm ci --prefix compat/js --ignore-scripts --no-audit --no-fund
python3 compat/run.py --boundaries
```

Seven JavaScript builds each receive 15 synthetic transactions. One and two ML-DSA-44 signers cover both limits at −1, 0 and +1 byte. Three signers cover the same three sizes around 12 KiB. The [generator](compat/js/boundaries.mjs) verifies each signature locally. It uses public test seeds and a dummy blockhash. Never fund those addresses.

An exact result requires V2 recognition, any available size check and a byte-for-byte round trip. [Saved outcomes](compat/boundaries.json) distinguish read errors, wrong versions, size refusals and serialization failures. Refusal above 8 KiB is consistent with the Edgenet limit. The full compatibility run checks these outcomes on each PQ refresh. Passing the 12 KiB probes earns `kib12_points` (+10) only when the stable build also passes V2 8 KiB runtime tests and no 8 KiB cap applies. For tested builds, `runtime_evidence.size_probes.exact_at_limit` reports the number of signer counts that round-trip at each exact limit. Preview builds carry their own results under `experimental` (unscored). Missing size probes mean untested. Solana Explorer’s reader gets the five transactions of exactly 8,192 and 12,288 bytes, saved in [compat/sizes.json](compat/sizes.json).

### SolPQ Sync and Graph

[Infrastructure](https://solpq.xyz/sync/#infrastructure) includes every indexed repository. Select a project to see both scores, inspect upstream packages or find downstream projects. The graph combines V2 test evidence with a curated package list in root Cargo and npm manifests. It records development, optional, peer and workspace scopes separately. Declarations do not establish which code a production build uses. Projects with no recorded links stay visible.

[Validator upgrades](https://solpq.xyz/sync/#validator-upgrades) groups client IDs by public repository. Compare the two most recent GitHub publications by date, including prereleases and older release lines. Check the linked operator notes before any rollout. The tracker cannot tell which release a validator runs.

[Protocol map](https://solpq.xyz/sync/#protocol-map) joins the SIMD directory to explicit Agave feature labels and Firedancer records with matching public keys. Each finalized mainnet observation includes its RPC slot. System accounts, absent accounts and unsupported encodings cannot establish activation. For selected proposals, client pull requests and dated Edgenet observations appear separately. A merged document can still describe a draft.

[Infrastructure JSON](https://solpq.xyz/infrastructure.json) exposes nodes, declarations, reader tests, releases, gates and implementation links. Each source has its own revision or observation date. The daily rescan proposes updates for review. Run these commands from the repository root to refresh manually with Python 3.11 or newer. The GitHub API calls accept an optional `GITHUB_TOKEN` for rate limits.

```sh
python3 scripts/infra_manifests.py
python3 scripts/validator_releases.py
python3 scripts/infra_gates.py
python3 scripts/protocol_map.py
python3 -m unittest tests.test_infra
```

Manifest refresh reuses unchanged commits. If the package catalog changes, regenerate the manifest snapshot from scratch. The protocol refresher checks the PRs listed in `data/protocol-map.json`. Review new links before adding them. Run `pnpm build` to regenerate the static feeds.

[Pulse](https://solpq.xyz/pulse/) combines the latest reviewed repository comparison, up to two publications per validator repository and the most recent updates to selected proposal and implementation PRs, plus [SolPQ updates](https://solpq.xyz/pulse/?category=project) from merged PRs in `data/project-updates.json`. Filter with `category=readiness|interop|validators|protocol|project` and `q`. Unchanged retests contribute one count. The [Atom feed](https://solpq.xyz/pulse.xml) and [Pulse JSON](https://solpq.xyz/pulse.json) refresh on publication. Use the [Pulse archive](https://solpq.xyz/pulse/?archive=1) or [history JSON](https://solpq.xyz/pulse-history.json) for retained revisions. A proposal or release can receive an update under the same ID. Repository comparison events expire from the feed when the baseline advances. Resolve relative links against `https://solpq.xyz`.

The daily rescan adds merged SolPQ PRs to the review branch after archiving the previous snapshot. It starts with the merge time of PR #190, checks that each merge belongs to the scanned commit’s history and skips `rescan/daily`. To preview the same changes locally, run `python3 scripts/project_updates.py` in a full checkout with GitHub CLI access. Review `git diff -- data/project-updates.json` before publishing. The collector preserves existing entries. Generated entries link to the PR and merge commit. The JSON feed includes the commit link in `mergeUrl` when available.

Before a manual refresh, run `pnpm pulse:archive` from the reviewed checkout with the locked dependencies installed. Include `data/pulse-history.json` in the same review as the refreshed inputs. The daily scan runs this step before collecting new data. The history starts with the first published Pulse snapshot. Each saved entry identifies its source commit. The ID and event timestamp together identify a revision. The current snapshot enters the archive on the next reviewed refresh.

Follow a project or SIMD on Pulse. The watchlist includes direct upstreams from the indexed manifests, regardless of which package version a project runs. Check each project before inferring compatibility. The home page and Pulse count unread updates in the current snapshot. Following and marking updates read use browser storage. Nothing is sent to a subscription service. If storage is unavailable, the list lasts only while the page is open.

While Pulse is visible, the network panel requests the [Solana Status summary](https://status.solana.com/api/v2/summary.json) directly every two minutes without credentials or a referrer. The panel shows the time of the check. Incidents never change readiness scores or enter the static feeds.

[Sync JSON](https://solpq.xyz/sync.json) compares the current scoreboard with a pinned snapshot. Use `baseCommit` and `generatedAt` to identify a comparison. The feed tracks new repositories, changed commits, runtime status and test evidence. A new test date alone can produce an update. Score changes are excluded. The daily rescan advances the baseline when it updates the scoreboard. For a manual refresh, run `python3 scripts/sync_baseline.py <previous-index-commit>` and review the generated file with the next snapshot.

The [graph](https://solpq.xyz/sync/#dependency-graph) includes untested projects whose recorded dependency passed zero of at least four V2 fixtures. Each entry in `dependencies` names the project commit, package, tested version and evidence date. Share the filtered URL to coordinate downstream tests. Generated workflows check source regressions. Use the actual project build for runtime confirmation.

### Replay the Edgenet payment

The [browser replay](https://solpq.xyz/sync/#payment-replay) rebuilds the System Program transfer using the original lifetime and configuration, verifies the ML-DSA-44 signature and compares the signed wire, saved Kit result and balance changes. It trusts the captured RPC metadata for execution and finality. No funds move during replay.

Run the independent reader against [the receipt](https://solpq.xyz/payment.json) with the locked experimental Kit build.

```sh
npm ci --prefix compat/js --ignore-scripts
node compat/js/payment.mjs
```

Optional `node compat/js/payment.mjs --capture` reads the pinned transaction from Edgenet again, checks it against its finalized block and replaces the local receipt with a new observation. This requires the same genesis and retained RPC history. The offline check survives a reset.

## Edgenet validator compatibility

Run the [Edgenet lab](docs/edgenet-lab.md) offline for fixture checks and modeled adoption. Public RPC comparisons and Linux validator observations are separate opt-in steps. These checks do not change readiness scores.

Run `pnpm -s edgenet --expect baseline` before an upgrade and save the JSON report. After the rollout, run the stricter check.

```sh
pnpm -s edgenet --expect upgraded
```

The check compares five finalized [Edgenet](https://edgenet.solana.com/) transactions with the RPC format proposed in [Agave block-production #131](https://github.com/anza-xyz/agave-block-production/pull/131) at `6f54b24`. It covers a single ML-DSA-44 signer, mixed signers, an 8,192-byte transaction, a second transaction in a block and a legacy transfer. It checks wire signatures, fees, address history and the base64, JSON and parsed JSON responses. The upgrade also requires ordered block IDs, transaction IDs and structured v2 signatures.

With no flags, `pnpm -s edgenet` accepts either consistent format. Read `observed` in the report. Mixed formats, missing receipts and RPC errors fail the check. If the genesis hash changes or history expires, verify the cluster and refresh the fixtures before drawing conclusions.

To replay the same responses through Kit, append `--kit /path/to/kit/packages/kit/dist/index.node.cjs`. Use a trusted local build of [Kit with TxV2 support](https://github.com/anza-xyz/kit/pull/2298). To include Kit in the offline replay, run `EDGENET_TEST_KIT=/path/to/kit/packages/kit/dist/index.node.cjs pnpm test`. Both commands load that file as code.

The probe only reads public data. It requires no wallet and cannot establish whether a new transaction would land. `pnpm test` replays the captured wires in `tests/fixtures/edgenet/wires.json` offline with modeled RPC responses.

### Current Edgenet receipts

The historical probe above stays pinned to its original genesis and receipts. The public Edgenet endpoint now reports a different genesis, so its result must not update that historical claim. Run the separate, read-only current-network probe to inspect the finalized V2 block at its pinned slot:

```sh
pnpm -s edgenet:current
```

It checks the network identity before and after the read, the finalized block hash, all three V2 wire round trips and typed-signature verification, the computed TxV2 ID lookup, and whether the display signature is accepted as a lookup key. Its JSON report contains counts and outcomes only. It does not save transaction wires or display signatures, and it does not send a transaction. This narrow base64 comparison does not test block ID-only responses or parsed JSON formats. Those remain the historical probe's scope.

Run `pnpm -s edgenet:current --compare-versions` to repeat each verified transaction ID lookup with `maxSupportedTransactionVersion` set to 1. This adds three read-only requests. The ID, finalized commitment and base64 encoding stay the same. A null result is recorded as `missing`. Only RPC error `-32015` counts as `rejectedVersion`. Other errors or inconsistent receipts fail the comparison.

In the [December 29 Edgenet observation](data/edgenet-version-ceiling.json), all three V2 transactions at slot 1,513,253 returned matching bytes with a V2 limit. All three lookups failed with a V1 limit. The separate display-signature test returned `WrongSize` three times with the V2 limit. These results cover one finalized block on the recorded network.

### Check an older TxV2 confirmation

Run `pnpm -s edgenet:current --compare-status-history` to compare two read-only `getSignatureStatuses` batches for the same three verified TxV2 IDs. The default probe skips both batches.

On December 29, 2026, the default lookup returned three nulls for Edgenet slot 1513253. With `searchTransactionHistory: true`, all three returned finalized at the original slot without an execution error. A missing recent status alone cannot establish transaction failure. This [saved comparison](data/edgenet-status-history.json) measures historical retrieval on one endpoint. It says nothing about fresh confirmation latency. See `statusHistoryEvidence` in [the interop feed](https://solpq.xyz/interop.json).

To compare individual Kit requests with both batches, install `npm ci --ignore-scripts --prefix compat/js` and run `pnpm -s edgenet:current --compare-kit-status`. Experimental Kit reproduced the three wire encodings and transaction IDs. Its six individual requests found zero recent statuses and three finalized historical statuses. The saved `kitIndividual` rows include the RPC context slot for each read. A bridge can use this lookup pattern, but the probe never sends a transaction or runs a bridge.

### TxV2 RPC and indexer format matrix

[`/txid-interop.json`](https://solpq.xyz/txid-interop.json) records an offline parser and storage matrix for the TxV2 RPC prototype at Agave commit `6f54b247` and its SDK transaction-ID implementation at `68650ae7`. It is not a deployed RPC contract, a validator result or a Solana standard.

The prototype accepts a V2 message hash as 64 hexadecimal characters, then creates a 64-byte signature-shaped lookup key by appending 32 bytes of `ff`. Its Base58 encoding is variable width. The included leading-zero fixture is 86 characters and the captured Edgenet V2 fixture is 88, so a parser or schema must validate decoded bytes instead of requiring an 88-character string. A padded Base58 input decodes as a V2 transaction ID, while an unpadded 64-byte Base58 input decodes as a legacy signature. The prototype displays a legacy ID as 128 hexadecimal characters, but its lookup parser rejects that display form.

The machine-readable cases exercise lowercase and uppercase V2 IDs, padded lookup keys, legacy signatures, malformed strings and wrong decoded widths. They provide compatibility evidence for local parsers and storage layouts only. Test live `getBlock`, `getTransaction`, subscriptions and Geyser behavior separately against a pinned implementation before claiming RPC interoperability.

## Data and reports

The [refresh log](REFRESH.md) lists the latest scores, changes to scanned commits and any repositories whose branch tips we could not verify.

- [data/scoreboard.json](data/scoreboard.json) supplies the index and the public `/data.json` download. The build writes evidence to `/evidence/<commit>.json`. Opening a row loads only that repository’s details. The dashboard reuses successful responses while the page remains open.
- [audit.py](audit.py) refreshes the scoreboard and [AUDIT_SUMMARY.md](AUDIT_SUMMARY.md). Run `python3 audit.py` with Git, an authenticated GitHub CLI and the [compatibility toolchains](compat/run.py). Before scanning, it runs `python3 compat/run.py --check` and `python3 compat/matrix.py`. A mismatch stops publication. When updating pinned packages, regenerate the saved outcomes with `python3 compat/run.py` and review the matrix before refreshing the index. CI checks the saved fixtures and scoring rules offline. Every day [a workflow](.github/workflows/rescan.yml) runs [scripts/rescan.py](scripts/rescan.py), which rescans repositories with new commits and looks for newer releases of the npm packages, two Rust crates and six tagged projects that we tested. Other tested builds are pinned to a commit or lockfile, so a change there is noticed when the repository moves. It also reports when a project upgrades the library behind its `library_test`. It opens one pull request when a result changes or a V2 test needs repeating, and a person merges it. A row keeps its commit while its results stay the same. A row whose limit comes from `library_test` or `no_reader` keeps its commit until a new review, library test or V2 test covers the newer one. The refresh script clones the configured branches into temporary directories and retains the previous snapshot if a repository fails. A repository that GitHub no longer serves keeps its last verified result and a note. After adding entries to `REPOS`, `python3 audit.py --missing` scans only those and keeps the commits of the others. For repositories that cover many chains, `SOLANA_PATHS` limits the scan to their Solana folders. `REVIEWED_LIMITS` lists the size limits that a person traced to the legacy format, found unused or found set to another size. It matches exact lines, so an edited line counts again. `REVIEWED_DEFINITIONS` does the same for a limit that depends on a constant in another file. `OTHER_ML_DSA` lists files whose ML-DSA code signs something other than transactions. Read new files there before adding them. The PR list and its verification date are maintained separately in the JSON file.
- [Compare finalized mainnet slots](https://solpq.xyz/research/#data-providers) · [Seven-day Helius RPC study](https://solpq.xyz/research/#mainnet-week) · [Download slot counts](https://solpq.xyz/mainnet-week-slots.csv)
- [Mainnet capacity results](https://solpq.xyz/research/#helius-mainnet) · Powered by [Helius LaserStream](https://www.helius.dev/laserstream). Helius provided complimentary infrastructure access for these benchmarks. [Download the finalized sample and modeled scenarios](https://solpq.xyz/laserstream.json).
- [replay/laserstream/](replay/laserstream/) rebuilds live mainnet blocks from Helius as TxV2 messages with ML-DSA-44 signers and reports which non-vote transactions would exceed 8,192 B and 12,288 B. It uses the same byte model as [replay/blocks.py](replay/blocks.py). For a [key-free replay](https://solpq.xyz/transactions/#laserstream), run `npm run bench:offline -- --rows` after installing the harness dependencies. RPC sampling needs `HELIUS_API_KEY`. LaserStream gRPC needs a Helius Business or Professional plan. On Dec 26, 2026, slots 486033778 through 486033780 matched the Python `measure()` reference on 864 of 864 non-vote transactions.
- [replay/blocks.py](replay/blocks.py) measures which mainnet transactions fit TxV2 with post-quantum signers. It samples whole blocks at random over seven days, then writes the site's figures to `blocks.json` and one row per transaction to `blocks.csv.gz`. A row's block and index locate the transaction. Rows that exceed 8,192 bytes also carry the signature. The older per-protocol sample from `replay.py` covers only seconds of traffic for some programs, so the site no longer quotes it. [replay/program.py](replay/program.py) samples one rarely used program across the same span. [replay/edgenet_shapes.mjs](replay/edgenet_shapes.mjs) signs rebuilt mainnet messages with real ML-DSA-44 keys and simulates them on Edgenet. [mainnet.py](mainnet.py) reads the program table, the deployed bytecode of each program and the facts under “Beyond signatures” from mainnet, and writes [public/mainnet-exposure.json](public/mainnet-exposure.json) and [public/mainnet-cryptography.json](public/mainnet-cryptography.json). The [roadmap](https://solpq.xyz/roadmap/) is kept by hand in [lib/roadmap.ts](lib/roadmap.ts). Check each entry against its source and update the date there. The other dated reports live in [app/reports/](app/reports/). A scoreboard refresh leaves these studies unchanged.
- [replay/capacity.py](replay/capacity.py) models how much block data post-quantum signatures need as the compute limit rises. It adds 900 random blocks to the same seven days, saves one row per transaction in `capacity.csv.gz` and writes `capacity.json`. `--check` recomputes everything except the shred counts. Those use Agave 4.5.2’s own shredder. Run `cargo build --release` in [replay/shred-count](replay/shred-count), which needs `libclang`, then add `--shreds replay/shred-count/target/release/shred-count`. `--collect` fetches the same blocks again.
- [replay/fees.py](replay/fees.py) models what a post-quantum transaction must pay to keep its rank once Agave 5.0 prices size. It reads fees, compute limits and sizes from the 240 random blocks in `blocks.json` and from every nearly full block in the capacity study, saves one row per transaction in `fees.csv.gz` and writes `fees.json`. Collection stops if a fee differs from what the chain charged, or if the charged cost leaves a remainder that is not whole pages of loaded accounts. The [inspector](https://solpq.xyz/transactions/#inspector) repeats the calculation in the browser, and `tests/fixtures/requested-costs.json` keeps both in step. `--check` recomputes the summary and `--collect` fetches the blocks again. [replay/fee_estimates.py](replay/fee_estimates.py) asks Helius to price two unsigned transactions that differ only in size and saves the answers. It needs `HELIUS_API_KEY`.
- [replay/inclusion.py](replay/inclusion.py) models who gets into a block when more transactions are waiting than fit. It mixes transactions from the nearly full blocks in `fees.csv.gz`, fills one block with a simplified copy of the Agave 5.0 scheduler and compares the share of switched transactions that get in before and after, with the current compute request and with a tighter one. `inclusion.csv.gz` numbers each fee payer and the accounts busy enough to hit the per-account limit. Results are in `inclusion.json`. `--check` repeats every trial and `--collect` fetches the accounts again. It leaves out later blocks, lock conflicts, bundles and tips.
- [replay/proposers.py](replay/proposers.py) models how much block data the three concurrent proposers of [New Constellation](https://github.com/wattenhoferSOL/SolanaMCP) need when users send several copies of a transaction or split a private one between them. It uses the nearly full blocks of `capacity.csv.gz`. The paper gives no value for its block size limit and no wire format, so the script names its assumptions for both.
- [compat/](compat/) runs finalized transactions through published SDK releases in TypeScript, Rust, Go, Python, Java, Kotlin and C#, through the crate that Agave uses to read transactions, and through the parsers of Firedancer, two of its forks and the Ledger Solana app, built from pinned source. It also calls the transaction readers of the projects in `compat/projects.json`. `python3 compat/run.py --check` repeats the tests with the locked versions and compares them with `compat/results.json`. The same run gives every SDK the transactions in `compat/invalid.json`: 34 that each break one rule and 12 valid ones, most at a limit. `compat/providers/resolve.py` records which Solana library a fresh install of each provider SDK brings in. `compat/invalid.mjs` builds and signs them and records the answer of an Edgenet node. `python3 compat/matrix.py` fetches every line of code cited in `compat/matrix.json` at its pinned version and checks the test results it refers to.
- [data/clients.json](data/clients.json) compares the index with the registry of validator client IDs and the stake each client reports on mainnet. [data/benchmarks.json](data/benchmarks.json) lists each benchmark with its raw file, commit and digest. `python3 scripts/coverage.py` checks the registry and every benchmark figure. Add `--record` to update the stake shares. [data/size-rules.json](data/size-rules.json) records which release of each client we read for its ranking rule. The daily rescan reports newer stable releases, including numbered vendor revisions. For a tag like `release/v4.5.2-rakurai.0`, record `release` as `4.5.2`, `tag_suffix` as `-rakurai` and `revision` as the integer `0`. Omit `revision` for unnumbered tags.
- [data/migration.json](data/migration.json) holds the migration time estimate. `python3 scripts/migration.py` recomputes it from the saved inputs, and `--record` reads the block limits, costs and traffic again.
- [data/migration-envelope.json](data/migration-envelope.json) is an offline capacity envelope for a key-registry registration campaign. It uses 19,601 transactions from 30 saved nearly-full blocks and reports integer registrations in 10%, 25% and 50% independent quotas, plus arithmetic residuals after those saved requested-compute aggregates. The residuals are not estimates of spare live capacity. Charged-compute residual is context only. It includes a unique-payer model and a shared-sponsor sensitivity case that adds a signature, a writable static key and its write-lock cost. It does not estimate users, wallet ownership, fees, ordering, inclusion, delays, lock conflicts, token-account movement or campaign duration. `uv run --with requests --with numpy scripts/migration_envelope.py` verifies the saved file.
- [lib/inspect.ts](lib/inspect.ts) sizes a transaction as V2 for the [inspector](https://solpq.xyz/transactions/#inspector). [public/replay-examples.json](public/replay-examples.json) keeps the raw bytes of the linked examples, because public RPC nodes drop old transactions. After collecting a new block sample, run `replay/blocks.py --examples`.
- The Dec 22, 2026 receipts record five primary-source runs: Jito bundle breakage, Falcon-512 differential fuzzing, Firedancer QUIC and Rotor fanout, STARK vote aggregation (a step Quantumglow avoids), and the SIMD-0772 ML-DSA-44 QUIC datagram verifier (`0xNyk/simd-0772-verifier` at `008d6ffe`). Measured results and modeled results are labeled separately. They do not change repository scores. The SIMD-0772 results at `008d6ffe` cover an earlier draft (`2d40958c`) with a 76-byte chunk header. Version 0.2.0 of the verifier follows the 44-byte header format merged on Dec 23. Jito-Solana, Firedancer, Squads v4, and both Agave rows link to the matching receipt. The SIMD-0772 verifier is also listed under Community and Research Prototypes as an unscored conformance suite.

### Tracked pull requests

`data/scoreboard.json` and `data/constellation.json` also store the pull requests used in past research. The site and its public JSON files leave them out. Pull requests never change a score. `scripts/refresh_prs.py` and `scripts/measure_prs.py` maintain the lists.

Use the following commands to refresh the curated pull requests, recheck public deployment records and benchmark receipts, and validate the saved replay offline. The PR refresh requires an authenticated GitHub CLI. The program check stops if deployment metadata has changed.

```sh
python3 scripts/refresh_prs.py data/scoreboard.json
python3 scripts/refresh_prs.py data/constellation.json
python3 scripts/measure_prs.py data/scoreboard.json data/constellation.json
python3 scripts/verify_snapshot.py --record
uv run --with requests --with numpy replay/blocks.py --check
uv run --with requests --with numpy replay/capacity.py --check
uv run --with requests --with numpy replay/fees.py --check
uv run --with requests --with numpy replay/inclusion.py --check
uv run --with requests --with numpy replay/proposers.py --check
python3 scripts/migration.py
uv run --with requests --with numpy scripts/migration_envelope.py
uv run --with requests --with numpy replay/replay.py --check
```

Run the measurement command after a PR or repository refresh. It reads source files from temporary Git repositories without running upstream code. The files in `data/` store the commit IDs and both scores for each measurement. A changed baseline or PR revision clears the previous measurement.

To collect a new sample, run `replay/blocks.py` without `--check`. The collector uses read-only public RPC calls. Run `pnpm test` after refreshing the data to verify the generated reports and rebuild the site.

## Browser workbench

The demo creates temporary keys in the tab and uses the current host for its sign-in message. It signs and verifies locally with a random transaction blockhash and never broadcasts. Keep funds out of demo addresses.

The TypeScript modules in [lib/sdk/](lib/sdk/) come from the original demo source map, with local imports and the missing [wallet type declarations](https://github.com/0xNyk/solana-pq-sdk-stack/blob/aa0e180b6f0dfa5d4057e4b7b74f4ce47fab1940/packages/wallet-standard-pq/src/types.ts) from the upstream SDK. The demo loads its signing libraries when you first generate a wallet.

## Search and analytics

Each repository has a shareable HTML report at `/repositories/<owner>/<name>/` using the lowercase GitHub path. The build generates the sitemap, robots file, structured data and social cards from the same snapshot. To host a fork, set `NEXT_PUBLIC_SITE_URL` to its public origin before building. The default is `https://solpq.xyz`. This variable is visible to browsers. Never put credentials in it.

The official site uses [Vercel Web Analytics](https://vercel.com/docs/analytics) for page views on both indexes and the repository reports. It sends the canonical page URL without query parameters or fragments. The app records no custom events, search terms or simulator inputs. `pq.vardek.xyz` redirects to `solpq.xyz` with HTTP 308. The wallet demo, local builds served on localhost, other hosts and visitors with Do Not Track or Global Privacy Control enabled do not load the analytics script. No analytics keys or project IDs are needed.
