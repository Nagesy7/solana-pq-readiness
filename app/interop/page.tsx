import experimentalBranches from "../../data/experimental-branches.json";
import InteropChecks from "./InteropChecks";
import SquadsReader from "./SquadsReader";
import Upgrades from "./Upgrades";
import { upgrades } from "../../lib/upgrades";
import Reviewed from "./Reviewed";
import RetestQueue from "./RetestQueue";
import { projectLocks, retestQueue } from "../../lib/retest-queue";
import Downstream from "./Downstream";
import ReportPage from "../ReportPage";
import { pageMetadata, source } from "../../lib/site";
import { reportPages } from "../../lib/sections";
import { matrix, replay } from "../../lib/interop-report";
import { resolved } from "../../lib/resolved";
import { evidenceLabels } from "../../lib/evidence-labels";
import { ReplayButton } from "../sync/Payment";
import Validators from "./Validators";
import Dependencies from "./Dependencies";
import DirectReaders from "./DirectReaders";
import { readiness } from "../../lib/readiness";
import s from "./interop.module.css";
import ReadinessStrip from "../ReadinessStrip";
const path = "/interop/";
const { title, description } = reportPages[path];
export const metadata = pageMetadata(path, title, description);
const outcomes: Record<string, string> = {
  exact: "Exact",
  check: "Size refused",
  read: "Read failed",
  write: "Write failed",
  changed: "Bytes changed",
  "wrong format": "Wrong format",
};
const num = (n: number) => n.toLocaleString("en-US");
const { receipt } = replay;
export default function Page() {
  return (
    <ReportPage
      path={path}
      summary={{
        title: "Dependency inventory",
        section: "resolved-dependencies",
        groups: Object.entries(evidenceLabels).flatMap(
          ([key, label]): [string, number][] => {
            const n = resolved.filter((r) => r.status === key).length;
            return n ? [[label, n]] : [];
          },
        ),
      }}
    >
      <ReadinessStrip focus="journeys" />
      <DirectReaders
        indexedTests={readiness.readers.tested}
        dependencyCount={projectLocks.length}
      />
      <section id="payment-readers" className={s.block}>
        <div className={s.head}>
          <h2>One payment, three readers</h2>
          <a href="/interop.json">Interop JSON ↓</a>
        </div>
        <p>
          Replay uses a saved payment. A fresh retest runs the chosen build
          against fixtures. Neither changes the published score. A new index
          scan applies the scoring rules to reviewed evidence.
        </p>
        <div className={s.panel}>
          <div className={s.wire}>
            <span>Edgenet · Slot {num(receipt.slot)}</span>
            <strong>{num(receipt.transfer.lamports)} lamports</strong>
            <span>V2 · {num(receipt.bytes)} bytes</span>
          </div>
          <div className={s.readers}>
            {replay.readers.map((r) => (
              <article key={r.repo}>
                <small>✓ Transfer matched</small>
                <h3>{r.name}</h3>
                <a
                  href={
                    r.repo === "anza-xyz/kit"
                      ? "https://www.npmjs.com/package/@solana/kit/v/" +
                        r.revision
                      : "https://github.com/" + r.repo + "/tree/" + r.revision
                  }
                >
                  {r.revision.length === 40
                    ? r.revision.slice(0, 10)
                    : r.revision}{" "}
                  ↗
                </a>
                <p>
                  {r.usesKit
                    ? "Explorer uses Kit " +
                      r.usesKit +
                      ". Its parser matched the signed message and transaction ID."
                    : r.checks.includes("roundTrip")
                      ? "Kit decoded the transfer, matched the ID and reproduced every byte."
                      : "The Rust reader checked the accounts and signed message independently of Kit."}
                </p>
              </article>
            ))}
          </div>
          <div className={s.replay}>
            <p>
              Recheck the signature and balances locally. The three parser
              results above come from an offline run on{" "}
              {replay.testedAt.slice(0, 10)}. The{" "}
              <a href="/payment.json">saved receipt</a> supplies finality.
            </p>
            <ReplayButton />
          </div>
        </div>
      </section>
      <Upgrades report={upgrades} />
      <InteropChecks />
      <SquadsReader />
      <section className={s.block} id="experimental-branches">
        <div className={s.head}>
          <h2>Experimental branches</h2>
          <a href="#release-matrix">Compare tested releases ↓</a>
        </div>
        <p>
          These changes appear on development branches. We inspected source
          only. No tests were run for these findings, and scores are unchanged.
        </p>
        <div className={s.panel}>
          {experimentalBranches.map((item) => {
            const github = "https://github.com/" + item.repo;
            return (
              <article
                className={s.detail}
                key={item.repo}
                id={"branch-" + item.repo.replace("/", "_")}
              >
                <div className={s.head}>
                  <h3>{item.name}</h3>
                  <time dateTime={item.observedAt}>{item.observedAt}</time>
                </div>
                <a href={github + "/tree/" + item.branch}>{item.branch}</a>
                {" · "}
                <a href={github + "/commit/" + item.sha}>
                  <code>{item.sha.slice(0, 8)}</code>
                </a>
                <p>{item.summary}</p>
                {item.packageChecks && (
                  <details>
                    <summary>Package checks · no public entries found</summary>
                    <p>
                      On {item.observedAt}, these exact registry lookups
                      returned HTTP 404. Other names and private registries were
                      outside the check.
                    </p>
                    <ul>
                      {item.packageChecks.map((check) => (
                        <li key={check.name}>
                          {check.registry} · <code>{check.name}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className={s.links}>
                  {item.evidence.map((e) => (
                    <a
                      key={e.path}
                      href={
                        github +
                        "/blob/" +
                        item.sha +
                        "/" +
                        e.path +
                        "#L" +
                        e.line
                      }
                    >
                      {e.label} ↗
                    </a>
                  ))}
                  <a href={github + "/tree/" + item.defaultSha}>
                    Default branch · {item.defaultSha.slice(0, 8)}
                  </a>
                  {item.releaseCompared ? (
                    <a
                      href={
                        github +
                        (item.comparisonSha
                          ? "/tree/" + item.comparisonSha
                          : "/releases/tag/" + item.releaseCompared)
                      }
                    >
                      {item.releaseCompared}
                    </a>
                  ) : (
                    <a href={github + "/releases"}>No GitHub release found</a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section className={s.block} id="release-matrix">
        <div className={s.head}>
          <h2>Pinned release benchmarks</h2>
          <a href="/transactions/#code-matrix">All SDK tests →</a>
        </div>
        <p>
          Compare legacy, V0 and V1 controls with V2 fixtures. The size tests
          use one signer. Exact means the reader returned identical bytes.
          Select a package to trace its consumers.
        </p>
        <div className={s.panel}>
          {matrix.map((row) => {
            const match = retestQueue.find(
              (r) => r.sdk === row.sdk && r.version === row.version,
            );
            return (
              <article className={s.build} key={row.sdk + row.version}>
                <div>
                  <a
                    href={
                      "?family=" +
                      encodeURIComponent(row.sdk) +
                      "#resolved-dependencies"
                    }
                  >
                    {row.sdk} ↓
                  </a>{" "}
                  <small>{row.channel}</small>
                  <code>{row.version}</code>
                  {match ? (
                    <a href={match.href}>
                      {match.projects.length} locked{" "}
                      {match.projects.length === 1 ? "project" : "projects"} ↓
                    </a>
                  ) : (
                    <small>No exact lock match</small>
                  )}
                </div>
                {(
                  [
                    ["Controls", row.controls],
                    ["V2", row.v2],
                  ] as const
                ).map(([label, v]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <b data-pass={v.complete && v.passed === v.total}>
                      {v.complete ? v.passed + "/" + v.total : "Incomplete"}
                    </b>
                  </div>
                ))}
                {[8192, 12288].map((bytes) => {
                  const result = row.boundaries.find(
                    (t) => t.bytes === bytes,
                  )?.outcome;
                  return (
                    <div key={bytes}>
                      <span>{bytes / 1024} KiB</span>
                      <b data-pass={result === "exact"}>
                        {result ? (outcomes[result] ?? result) : "Untested"}
                      </b>
                    </div>
                  );
                })}
                <div>
                  <span>Fixtures / size tests</span>
                  <code>
                    {row.testedAt.slice(0, 10)} /{" "}
                    {row.boundaries.length
                      ? row.boundaryTestedAt.slice(0, 10)
                      : "—"}
                  </code>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <Reviewed />
      <RetestQueue />
      <Downstream />
      <Dependencies rows={projectLocks} />
      <Validators />
      <section className={s.block} id="release-retests">
        <div className={s.head}>
          <h2>Automated retests</h2>
          <a href={source + "/actions/workflows/interop-retest.yml"}>
            View runs and artifacts ↗
          </a>
        </div>
        <p>
          On release dispatch and daily at 06:23 UTC, GitHub Actions checks npm
          for the latest Kit and web3.js releases. It compares saved fixtures
          against pinned builds and flags regressions. Download the run artifact
          for individual results and projects to retest. Scores change only
          after review.
        </p>
        <pre>
          python3 scripts/interop_retest.py --package @solana/kit
          --fail-on-regression
        </pre>
        <a href={source + "#solpq-interop"}>Reproduce the checks ↗</a> ·{" "}
        <a href="/developers/#ci-check">Add CI to your project →</a>
      </section>
    </ReportPage>
  );
}
