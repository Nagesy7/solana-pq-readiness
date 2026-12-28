import { scannerCommit } from "../../lib/agents";
import { officialOrigin, source } from "../../lib/site";

export const dynamic = "force-static";

const text = `# SolPQ

SolPQ publishes evidence about post-quantum transaction compatibility across the Solana ecosystem. Scores are leads for review. They do not establish validator acceptance, application behavior, or production readiness by themselves.

## Start here

- Index and repository reports: ${officialOrigin}/
- Developer guide and CI workflow generator: ${officialOrigin}/developers/
- Agent instructions for a reviewed checkout: ${officialOrigin}/AGENTS.md
- Machine-readable index: ${officialOrigin}/data.json
- Decision summary with named metrics: ${officialOrigin}/readiness.json
- Interoperability evidence: ${officialOrigin}/interop.json
- Infrastructure, protocol and dependency evidence: ${officialOrigin}/sync.json
- Recorded payment receipt: ${officialOrigin}/payment.json
- Source repository: ${source}

## Reviewed outcomes

Use /pulse/?category=interop and /pulse.json for published runs. In /interop.json, reviewedRetests contains per-wire SDK outcomes and current lockfile matches. readerProbe covers a pinned Allbridge method with simulated HTTP replies. Use readerComparison.variants to compare the locked SDK, the preview and an in-memory V2 decoder change on the same fixtures. Only the locked run represents the pinned reader with its original dependency. These replays cannot establish full application behavior or network acceptance.

## Mainnet capacity

Read /providers.json for benchmark attribution and /research/#data-providers for local comparisons. Preserve the published dataset’s support.disclosure when citing results. Support arrangements are specific to each dataset. Match support.providerId and support.serviceId to /providers.json and resolve the service agreement within its provider. The optional startedOn records when support began, independently of the block sample period. See /research/#provider-history for historical credits. Treat ended=true or endsAt at or before the current UTC time as past support. An undated credit establishes no ongoing commitment. Archived studies retain their original attribution. Compare only shared finalized slots processed under the same model. Report unmatched coverage separately. Agreement on aggregates cannot establish provider latency.

Use /mainnet-week.json and /mainnet-week-slots.csv for the seven-day Helius RPC study. Report the date range, retrieved slots and execution scope. The 17 curve entries count modeled transactions strictly over 8,192 through 16,384 bytes in 512-byte steps. highLoad selects the top tenth by non-vote execution CU. Compare packing and packingOutcomes at the same adoption level. Report additional wire fits separately from the net change in packed transactions under the modeled 5 MiB and 100M execution CU budgets. This systematic sample is separate from the LaserStream samples.

For /research/#block-concentration use /block-concentration.json. Within each sample and wire limit, compare topOverflows / overflows with topMeasured / measured for the same blocks. affectedBlocks counts blocks with at least one modeled overflow. Rankings differ by limit and do not measure observed failures.

For /research/#lookup-budget compare groups["lookup:2"] and groups["static:2"] in /mainnet-week.json or its highLoad subset. Divide over8192 or over12288 by measured within each group. Both include execution failures. The model inlines loaded addresses. These are different transaction populations, so the rates cannot establish a causal effect of address lookup tables.

Use /research/#byte-study and /byte-study.json for the separate two-signer byte breakdown from consecutive LaserStream slots checked against Helius RPC. Divide component totals by the same cohort count for means. Do not add marginal percentiles, infer causality or pool these rows with the weekly sample.

Compare the two 100-block samples at /research/#token-cohorts with /token-cohorts.json. Report matched mass and the absent four-signer Burn group when matching on instruction position and tag. For /research/#peak-byte-pressure use /peak-byte-pressure.json. Index all series by the same times array of UTC starts. These overlapping 15-minute windows include every observed block. The constrained subset at /research/#fee-stress uses /fee-stress.json. Compare three orderings at /research/#fee-order with /fee-order.json. All packed deltas are 12 KiB minus 8 KiB. Leader fee estimates exclude tips.

For block sensitivity use /token-concentration.json. Each of three fixed samples omits one block at a time from the numerator and denominator. These ranges are descriptive, not confidence intervals. For block losses use /packing-distribution.json. Each observed block appears once in 16 non-overlapping intervals. Gross loss is a positive count. Subtract it from gross gain to obtain net packed. Never sum overlapping windows.

Use /research/#wire-pressure and /wire-pressure.json for the pinned 12 KiB overflow study and per-byte and per-CU fee estimates. signatureSlotLowerBound uses ceil((pqBytes - 12288) / 3734) with message bytes fixed. It is not evidence that a signer is removable, and rows that would require every signer slot are separated. Keep historical execution results, modeled overflow and estimated leader fees separate. Do not extrapolate the nine stress cases to mainnet.

Use /research/#program-overflow for direct program calls. Compare windows independently. Optional programReplay in /mainnet-week.json groups transaction signatures, not proposal approvals. observedMinutes in /laserstream.json counts nonempty 60-second bins ending at windowEnd and cannot establish completeness.

Use /research/infrastructure/ and /validator-demand.json for modeled packed ledger bytes per observed block at each PQ adoption rate. The next three hours appear separately at /validator-followup.json and /research/infrastructure/#replication. Divide each sample or interval total by its own observed block count. The Linux validator I/O collector runs locally. No device writes, NAND wear or latency can be inferred from this feed.

Use /stream-coverage.json and /research/#stream-coverage for a fixed finalized Helius RPC comparison. The sampledRanges and returnedRanges pairs are inclusive. Report both bounds. Gaps in RPC results do not prove skipped slots. Never apply this ratio to a different rolling window.

Use /laserstream.json and /research/#helius-mainnet for finalized mainnet samples collected via Helius LaserStream. Report the first and last observed block times, block count and measured denominator. Check observed minutes separately for each window. A full day can fall within a partial week. Wire sizes, data shreds and packing are modeled. Program rows count direct instructions once per transaction per tracked program and may overlap.

## Read the decision summary

Use /readiness.json for named metrics derived from the same snapshot as the home page. schemaVersion is 1. Coverage is tested rows over eligible readers. Success is passes over tested rows. Verified share is passes over eligible readers. A zero denominator is No data. Keep stable, preview and source-pinned builds separate. Do not add preview SDK passes to repository reader passes. Targets, cluster activation and observed use are separate fields. Missing adoption is Unknown.

## Check ecosystem progress

Read progress in /sync.json for transaction projects, direct V2 results, lockfile coverage and Edgenet source matches. Each cohort links to its filtered index. An SDK pass does not establish application support. Compare observedAt with collectedAt before citing deployment evidence.

Use /interop/#interop-checks and /interop.json to compare lifiReader, nonceReader, statusHistoryEvidence.kitIndividual and feeRounding. Separate offline decoding and signing from read-only status queries and unsigned fee quotes. None of these checks submits a payment.

For Squads, match squadsReader.repo and commit in /interop.json. The smart-account-core Kit reader has a separate RPC ceiling from the indexed web3.js path. Check withinRequestedVersion before using direct decoder results. rpcEvidence covers a different set of finalized Edgenet transactions. Follow separateReader.href in /upgrades.json for reproduction steps.

## Compare SDK upgrade paths

Use /upgrades.json and /interop/#upgrade-paths. Check observedAt, then select the family and match the project commit. Compare reviewed fixture changes for each exact candidate. A missing channel result is untested. Share plans[].upgradeHref for the selected comparison. Follow the project href to verify the actual transaction reader in isolation. Never install a preview automatically or infer application support from an SDK replay.

## Prioritize an SDK retest

Read retestQueue in /interop.json. Each entry groups an exact Kit or web3.js lockfile version by project count. Open projects[].href for the application plan. Confirm the active import for multi-version locks. The command installs and runs SDKs, including npm latest and pinned references. Use an isolated checkout without credentials. A project can appear under multiple versions.

## Follow a blocker

In /interop.json, dependencies[].retest includes the next check, an application review prompt and links to the exact graph selection, local commands and CI. A library result leaves the application untested. downstream[].readers[] includes the operation, release, fixture outcomes, result link and probe command. Run the command from a reviewed SolPQ checkout without credentials. Exit 0 means the saved outcomes matched, including known failures. Exit 1 means a change and exit 2 means incomplete evidence or invalid arguments.

## Local review

For bundled reports, use \`python3 solpq.py report --batch --json anza-xyz/agave anza-xyz/kit\`. These records are the pinned clone snapshot, so cite \`generated_at\` and refresh against \`/data.json\` when freshness matters. Unlisted repositories have no bundled report. Run \`check\` against their local checkout instead.

Use the upstream owner/repository name, even in a fork. The command scans local files and uploads nothing.

\`\`\`sh
uvx --from git+${source}@${scannerCommit} solpq check . --repo owner/repo --base HEAD --json
\`\`\`

For pull requests, use the actual base commit and add \`--fail-on-regression\`. In GitHub Actions, add \`--github-summary\` to append per-check score changes to the job summary. Read the cited file and line before changing code. A missing match or a higher score does not prove runtime support. The developer guide contains CI, runtime and interoperability workflows: ${officialOrigin}/developers/

## Evidence boundaries

Interop replays saved public fixtures. Downstream and release probes identify exact reader and dependency behavior. Validator deployment records describe observed builds and feature observations. Keep those claims separate from a fresh validator execution or application test.
`;

export function GET() {
  return new Response(text, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
