import { reportBrief } from "../../../../lib/reportBrief";
import { syncFeed } from "../../../../lib/sync";
import { projectLocks } from "../../../../lib/retest-queue";
import { resolutionHref } from "../../../../lib/retest";
import Command from "../../../CopyCommand";
import {
  readiness as dashboard,
  resultLabels,
} from "../../../../lib/readiness";
import { offlineSigners } from "../../../../lib/offlineSigners";
import { readerSource } from "../../../../lib/readerSource";
import refresh from "../../../../public/source-refresh.json";
import unreleasedScores from "../../../../data/unreleased-scores.json";
import experimentalBranches from "../../../../data/experimental-branches.json";
import { ResultsBackLink } from "../../../ResultsNavigation";
import CopyEvidence from "./CopyEvidence";
import { pathToMax } from "../../../../lib/path";
import { previews } from "../../../../lib/previews";
import { dependencies } from "../../../../lib/graph";
import { blockerHref } from "../../../../lib/blockerLinks";
import SiteFooter from "../../../SiteFooter";
import SiteHeader from "../../../SiteHeader";
import type { CSSProperties } from "react";
import {
  audit as snapshot,
  findReport,
  reportParams,
} from "../../../../lib/reports";
import {
  guideLink,
  origin,
  reportPath,
  source,
  pageMetadata,
} from "../../../../lib/site";
import constellation from "../../../../data/constellation.json";
import PageViews from "../../../Analytics";
import JsonLd from "../../../JsonLd";
import {
  runtimeLabels,
  runtimeState,
  tierLabel,
  tierOf,
  tiers,
} from "../../../../lib/audit";
import { Evidence } from "../../../Evidence";
import "../../../dashboard.css";
import styles from "./report.module.css";

export const dynamicParams = false;
export function generateStaticParams() {
  return reportParams();
}

const constellationByRepo = new Map<
  string,
  (typeof constellation.repos)[number]
>();
for (const r of constellation.repos) {
  const key = r.repo.toLowerCase();
  if (!constellationByRepo.has(key)) constellationByRepo.set(key, r);
}

type Props = PageProps<"/repositories/[owner]/[name]">;
async function report({ params }: Props) {
  const repo = findReport(await params);
  const path = reportPath(repo.repo);
  const client = constellationByRepo.get(repo.repo.toLowerCase());
  const brief = reportBrief(repo);
  const title =
    repo.repo +
    " · PQ " +
    repo.score +
    "/" +
    (repo.max_score ?? 100) +
    " · " +
    brief.status +
    " | SolPQ";
  const description = [
    repo.repo,
    brief.status,
    brief.row && brief.provenance,
    (repo.source_note ? "Last verified source " : "Scan ") +
      repo.short_sha +
      " · " +
      snapshot.audit_date,
    brief.action,
  ]
    .filter(Boolean)
    .join(" · ");
  return { repo, client, path, title, description };
}
export async function generateMetadata(props: Props) {
  const { path, title, description } = await report(props);
  return pageMetadata(path, title, description);
}
export default async function Report(props: Props) {
  const { repo, client, path, title, description } = await report(props);
  // Keep the comparison only while the report tracks the indexed or measured main revision.
  const comparison = unreleasedScores.find(
    (item) =>
      item.repo === repo.repo &&
      (item.base === repo.head_sha || item.main === repo.head_sha),
  );
  const observation = refresh.repositories.find(
    (row) => row.repo === repo.repo && row.index === repo.head_sha,
  );
  const signerEvidence = offlineSigners.find(
    (signer) => signer.repo === repo.repo,
  )?.evidence;
  const proposals = observation?.proposals.filter(
    (item) =>
      item.head !== repo.head_sha &&
      (!comparison || item.ref !== "PR #" + comparison.pull),
  );
  const blocker = dependencies.find((e) => e.repo === repo.repo);
  const maximum = repo.max_score ?? 100;
  const track = repo.source_only ? "Programs & tools" : "Transaction handling";
  const verdict = repo.source_only
    ? "Source checks only"
    : runtimeLabels[runtimeState(repo)];
  const next = pathToMax(repo, previews).steps[0];
  const tested = repo.runtime_evidence ?? repo.library_test;
  const {
    row: result,
    status,
    provenance,
    action,
    owner,
    parser,
  } = reportBrief(repo);
  const reader = parser ?? readerSource(repo);
  const scope = result ? resultLabels[result.kind] + " · " + provenance : null;
  const upstreamScan = owner
    ? snapshot.repos.find((row) => row.repo === owner)?.head_sha
    : undefined;
  const changes = syncFeed.changes.filter(
    (change) => change.repo === repo.repo,
  );
  const lock = projectLocks.find(
    (item) => item.repo === repo.repo && item.commit === repo.head_sha,
  );
  const evidence = [
    `SolPQ · ${repo.repo} · ${repo.score}/${maximum} · ${track}`,
    `Scanned ${snapshot.audit_date} · ${repo.head_sha}`,
    verdict,
    ...(repo.source_note
      ? ["Last verified source. The host returned 404 during this scan."]
      : []),
    action,
    ...(lock
      ? [
          "Dependency path · " +
            (lock.path ?? "Unknown") +
            " · upstream " +
            (owner ?? "unknown"),
        ]
      : []),
    ...(client
      ? [
          "Constellation · " +
            client.score +
            "/100 · static scan " +
            constellation.audit_date +
            " · " +
            client.head_sha,
        ]
      : []),
    ...(scope ? [scope] : []),
    ...(tested
      ? [
          `${repo.runtime_evidence ? "Runtime test" : "Library only"} · ${tested.package}@${tested.version} · ${tested.passed}/${tested.fixtures} V2 fixtures passed on ${tested.tested_at.slice(0, 10)}`,
        ]
      : []),
    ...(reader
      ? [
          "Pinned source build · no stable release verified",
          (reader.tested_repo === repo.repo
            ? "Tested reader"
            : "Reader pinned by Cargo.lock") +
            " · https://github.com/" +
            reader.tested_repo +
            "/tree/" +
            reader.tested_sha,
        ]
      : []),
    next ? "Next check · " + next.title : "Keep the checks running in CI.",
    origin + path + "#pq-evidence",
    origin + "/evidence/" + repo.head_sha + ".json",
  ].join("\n");
  const percent = Math.round((repo.score / maximum) * 100);
  const tier = tiers[tierOf(repo)];
  const readiness = repo.no_reader
    ? tierLabel(repo).toLowerCase()
    : repo.grade.toLowerCase() + " readiness";
  return (
    <>
      <SiteHeader page="report" hasConstellation={!!client} />
      <main id="content" tabIndex={-1} className="audit-report">
        <PageViews path={path} />
        <JsonLd
          data={{
            "@type": "Report",
            headline: title,
            description,
            url: origin + path,
            datePublished: snapshot.generated_at,
            isPartOf: [
              { "@id": origin + "/#dataset" },
              ...(client
                ? [{ "@id": origin + "/constellation/#dataset" }]
                : []),
            ],
            about: {
              "@type": "SoftwareSourceCode",
              name: repo.name,
              codeRepository: repo.url,
              version: Array.from(
                new Set([repo.head_sha, client?.head_sha ?? repo.head_sha]),
              ),
            },
          }}
        />
        <nav className={styles.bar} aria-label="Repository navigation">
          <div className="report-breadcrumb">
            <ResultsBackLink
              repo={repo.repo}
              track={repo.source_only ? "source" : "runtime"}
            >
              <span aria-hidden="true">←&nbsp;</span>
              <span className={styles.all}>All&nbsp;</span>repositories
            </ResultsBackLink>
          </div>
          <div className="report-jumps">
            <a href="#pq-evidence">PQ evidence ↓</a>
            <a href="#next-steps">Next steps ↓</a>
            {client && (
              <a href="#constellation">
                Constellation
                <span className={styles.extra}>
                  &nbsp;· {client.score}/100
                </span>{" "}
                ↓
              </a>
            )}
          </div>
        </nav>
        <section className={styles.hero} aria-labelledby="report-title">
          <div className={styles.heading}>
            <div className={styles.eyebrow}>
              <span>Post-quantum readiness</span>
              <span>
                Scanned {snapshot.audit_date} · {repo.short_sha}
              </span>
            </div>
            <h1 id="report-title">{repo.name}</h1>
            <p className={styles.identity}>
              <code aria-current="page">{repo.repo}</code>
              <span aria-hidden="true">·</span>
              <span>Edgenet {snapshot.edgenet_version}</span>
            </p>
            {repo.source_note && (
              <p>
                Last verified source at {repo.short_sha}. GitHub returned 404
                during this scan. The reason is unknown.
              </p>
            )}
            <div className={styles.heroActions}>
              <a
                href={
                  lock && !repo.source_note
                    ? resolutionHref(repo.repo)
                    : repo.source_note
                      ? "#pq-evidence"
                      : result?.kind === "direct_fail" && repo.runtime_evidence
                        ? "#fixture-results"
                        : "#next-steps"
                }
              >
                {action}
              </a>
              <a href={guideLink(repo.repo, "local-check")}>
                Check a local branch
              </a>
              <a href={guideLink(repo.repo, "agent-setup")}>Set up agent</a>
              <a href={guideLink(repo.repo, "ci-check")}>
                Generate PQ workflow
              </a>
            </div>
          </div>
          <div
            className={styles.scorePanel}
            style={
              {
                "--full-rows": Math.floor(percent / 10),
                "--remainder": percent % 10,
                "--grade": `var(--${tier.color})`,
              } as CSSProperties
            }
          >
            <div
              className={styles.gauge}
              role="img"
              aria-label={`${repo.score} of ${maximum} points, ${readiness}`}
            >
              <div>
                <strong>{repo.score}</strong>
                <span>of {maximum}</span>
              </div>
            </div>
            <div className={styles.scoreCopy}>
              <span className={styles.status}>{readiness}</span>
              <p>{verdict}</p>
              {comparison && (
                <p>
                  <a
                    href={`https://github.com/${repo.repo}/pull/${comparison.pull}`}
                  >
                    PR #{comparison.pull}
                  </a>{" "}
                  · <strong>unreleased, not counted</strong>
                  <br />
                  Raw source score of {comparison.sourceScore}/100 on the PR at{" "}
                  <a
                    href={`https://github.com/${repo.repo}/commit/${comparison.head}`}
                  >
                    {comparison.head.slice(0, 8)}
                  </a>{" "}
                  and {comparison.mainSourceScore}/100 on main at{" "}
                  <a
                    href={`https://github.com/${repo.repo}/commit/${comparison.main}`}
                  >
                    {comparison.main.slice(0, 8)}
                  </a>
                  .{" "}
                  <a href={`${source}/commit/${comparison.scanner}`}>
                    Scanner revision
                  </a>
                  <br />
                  These source checks give no release or runtime credit.
                </p>
              )}
              {observation?.held && (
                <p>
                  {observation.held} Current default branch{" "}
                  <a
                    href={`https://github.com/${repo.repo}/commit/${observation.head}`}
                  >
                    {observation.branch} at {observation.head?.slice(0, 8)}
                  </a>{" "}
                  scored {observation.raw}/100 on source only. This result is
                  excluded from the published score.
                </p>
              )}
              {observation && !!proposals?.length && (
                <details>
                  <summary>
                    {proposals.length} {proposals.length === 1 ? "ref" : "refs"}{" "}
                    · unreleased, not counted
                  </summary>
                  <p>
                    {refresh.date} · Raw source checks only. Matches can come
                    from other networks, examples or tests. No release or
                    runtime credit.
                  </p>
                  <ul>
                    {proposals.map((item) => (
                      <li key={item.url} style={{ overflowWrap: "anywhere" }}>
                        <a
                          href={
                            item.url === signerEvidence
                              ? "#pq-evidence"
                              : item.url
                          }
                        >
                          {item.ref}
                        </a>{" "}
                        ·{" "}
                        <a
                          href={`https://github.com/${repo.repo}/commit/${item.head}`}
                        >
                          {item.head.slice(0, 8)}
                        </a>{" "}
                        · {item.raw === null ? "Unscored" : item.raw + "/100"} ·{" "}
                        {item.kind}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {observation && (
                <p>
                  <a href="/source-refresh.json">Source coverage</a> ·{" "}
                  <a href="/branch-leads.json">Branch matches</a> ·{" "}
                  {observation.branches > 0 &&
                    `${observation.complete} of ${observation.branches} listed branches fully checked. `}
                  {observation.coverage}
                </p>
              )}
              {scope && <p>{scope}</p>}
              {result?.kind === "indirect" && (
                <p>
                  Application untested · {owner ?? "Upstream unknown"} ·{" "}
                  {lock?.path ?? "Path unknown"}
                </p>
              )}
              {result?.kind === "stale" && <p>{result.reason}</p>}
              {repo.score === maximum && (
                <p>Full points for this track’s checks only.</p>
              )}
              <a href="#next-steps">
                {next ? "See next steps" : "Keep checks passing"} ↓
              </a>
            </div>
          </div>
        </section>
        <div className={styles.tools}>
          <a
            href={`/sync/?project=${encodeURIComponent(repo.repo)}#infrastructure`}
          >
            Trace in Sync <span aria-hidden="true">↗</span>
          </a>
          <a
            href={
              "/pulse/?subject=" +
              encodeURIComponent(repo.repo) +
              "#pulse-updates"
            }
          >
            Watch updates
          </a>
          {blocker && <a href={blockerHref(blocker)}>View V2 blocker</a>}

          {experimentalBranches.some((item) => item.repo === repo.repo) && (
            <a href={"/interop/#branch-" + repo.repo.replace("/", "_")}>
              Experimental PQ source →
            </a>
          )}
          <a href={result ? "/#software" : "/#scoring"}>
            {result ? "Compare builds" : "Scoring rules"}
          </a>
          <a href="#changes">What changed</a>
          <CopyEvidence text={evidence} />
        </div>
        <div className={styles.method}>
          <details className={styles.context}>
            <summary>
              <h2>What this score means</h2>
            </summary>
            <p>
              {repo.source_only ? (
                <>
                  Scored on the{" "}
                  <strong>programs &amp; tools (source-only)</strong> track:
                  five applicable static checks worth 20, 10 or 0 points each
                  (100 max). Full credit on signatures requires post-quantum
                  primitives without a fixed 64-byte limit on the PQ path, so
                  zero-breakage non-crypto repositories reach 90/100 and
                  PQ-native repositories reach 100/100. Any breakage failure
                  caps the score at 60/100. This track is left out of the
                  transaction-handling average.
                </>
              ) : (
                <>
                  Each source check contributes 10, 5 or 0 points (50 max). Full
                  credit on signatures requires post-quantum primitives without
                  a fixed 64-byte limit on the PQ path.{" "}
                  {repo.no_reader
                    ? "This transaction-lifecycle repository has no standalone raw transaction decoder to test for the remaining 50 runtime and PQ points, so it caps at 50/100 and is left out of the tested reader average."
                    : "The other 50 points require a complete V2 8 KiB test pass (+20), 12 KiB wire support without an 8 KiB cap (+10), and verified end-to-end PQ signing and verification (+20)."}
                </>
              )}
            </p>
          </details>
          <a href="/#scoring">See how the 100-point score is formed</a>
        </div>
        <div id="pq-evidence">
          <Evidence
            repo={
              reader && repo.runtime_evidence
                ? {
                    ...repo,
                    runtime_evidence: { ...repo.runtime_evidence, ...reader },
                  }
                : repo
            }
            nextStepsId="next-steps"
            previews={previews}
          />
        </div>
        {client && (
          <section id="constellation">
            <div className="meta">
              New Constellation proposal · {constellation.audit_date} ·{" "}
              {client.short_sha}
            </div>
            <h2
              style={{
                color:
                  client.grade === "UNOBSERVED"
                    ? "var(--muted)"
                    : `var(--${tiers[tierOf(client)].color})`,
              }}
            >
              Constellation readiness · {client.score}/100
            </h2>
            <p>
              This independent score measures transaction handling in source
              code. An unobserved signal earns zero points.{" "}
              {client.no_client &&
                "Our scan and review found no code here that sends or prices transactions, apart from any developer tools and demos, so it is not counted in the average. "}
              <a href="/constellation/#scoring">Read the five rules</a> or{" "}
              <a href="/constellation/#repositories">compare repositories</a>.{" "}
              <a href={guideLink(client.repo, "local-check", true)}>
                Check a Constellation branch
              </a>{" "}
              ·{" "}
              <a href={guideLink(client.repo, "agent-setup", true)}>
                Set up Constellation agent
              </a>{" "}
              ·{" "}
              <a href={guideLink(client.repo, "ci-check", true)}>
                Generate Constellation workflow
              </a>
              .
            </p>
            <Evidence repo={client} kind="constellation" />
          </section>
        )}
        <section id="changes" className={styles.changes} tabIndex={-1}>
          <h2>What changed</h2>
          <p>
            Compared with{" "}
            <a
              href={
                source +
                "/blob/" +
                syncFeed.baseCommit +
                "/data/scoreboard.json"
              }
            >
              the {syncFeed.baseAt.slice(0, 10)} snapshot
            </a>{" "}
            through {syncFeed.generatedAt.slice(0, 10)}. The retained comparison
            lacks earlier scores and rubric versions, so a score delta is
            unknown.
          </p>
          {changes.length ? (
            <ul>
              {changes.map((change, i) => (
                <li key={i}>
                  <strong>{change.kind}</strong> · {change.before} →{" "}
                  {change.after}
                </li>
              ))}
            </ul>
          ) : (
            <p>No revision or test changes recorded in this window.</p>
          )}
          <p>
            {status} as of {dashboard.provenance.freshness.asOf?.slice(0, 10)}.{" "}
            {result?.kind === "stale" && result.reason}{" "}
            <a href="/sync/#sync-changes">Compare other projects</a> ·{" "}
            <a
              href={
                "/pulse/?subject=" +
                encodeURIComponent(repo.repo) +
                "#pulse-updates"
              }
            >
              Follow in Pulse
            </a>
          </p>
          {lock && (
            <details>
              <summary>Review an upstream request</summary>
              <p>
                Copy and edit this public evidence before sharing. SolPQ sends
                nothing.
              </p>
              <Command
                block
                label="Upstream request"
                text={`For ${owner ?? lock.package} maintainers
Upstream source scan: ${upstreamScan ? upstreamScan + " on " + snapshot.audit_date : "unknown"}. The test below concerns the package version.
SolPQ tested ${lock.package}@${lock.version} on ${lock.tested_at.slice(0, 10)}. It read ${lock.passed}/${lock.fixtures} V2 fixtures. The application was not tested.
Downstream: ${repo.repo}@${repo.head_sha} · ${lock.path ?? "Dependency path unknown"} · resolved versions: ${lock.versions.join(", ") || "unknown"}.
Please confirm which version reaches the reader and share a reproduction against the saved fixtures.
${origin + path}#pq-evidence`}
              />
              <a href={resolutionHref(repo.repo)}>
                Check the dependency path and retest
              </a>
            </details>
          )}
        </section>
        <div className="report-actions">
          <a href={source + "/blob/main/audit.py"}>Audit methodology</a>
          <a href={"/evidence/" + repo.head_sha + ".json"}>PQ JSON</a>
          {client && (
            <a href={"/constellation/evidence/" + client.head_sha + ".json"}>
              Constellation JSON
            </a>
          )}
        </div>
      </main>
      <SiteFooter kind="pq" />
    </>
  );
}
