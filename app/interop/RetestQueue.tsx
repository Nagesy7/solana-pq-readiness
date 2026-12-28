import reader from "../../data/allbridge-reader.json";
import { retestCoverage, retestQueue } from "../../lib/retest-queue";
import Command from "../CopyCommand";
import s from "./interop.module.css";

export default function RetestQueue() {
  const projects = new Set(
    retestQueue.flatMap((r) => r.projects.map((p) => p.repo)),
  );
  const memberships = retestQueue.flatMap((r) => r.projects);
  const revisions = new Set(memberships.map((p) => p.repo + "@" + p.commit));
  return (
    <section className={s.block} id="retest-queue">
      <div className={s.head}>
        <h2>Which release to retest first</h2>
        <a href="/interop.json">Download evidence ↓</a>
      </div>
      <p>
        {projects.size} projects list {retestCoverage.total} Kit or web3.js
        versions. The queue ranks versions by project count. A lockfile can
        include several versions. Confirm which one the application imports. The{" "}
        {memberships.length} project and version pairs cover {revisions.size}{" "}
        distinct repository revisions. A reviewed SDK still needs an application
        test.
      </p>
      <div className={s.coverage}>
        <strong>
          {retestCoverage.reviewed} of {retestCoverage.total} versions reviewed
        </strong>
        {retestCoverage.remaining > 0 && (
          <span>{retestCoverage.remaining} awaiting SDK retests</span>
        )}
        {retestCoverage.next && (
          <a href={retestCoverage.next}>Next unreviewed version ↓</a>
        )}
      </div>
      <details className={s.next}>
        <summary>Retest all locked versions</summary>
        <p>
          Run this in a disposable SolPQ checkout without credentials. It tests
          each locked SDK version alongside npm latest and the pinned
          references. Review the JSON results before updating evidence.
        </p>
        <Command
          block
          label="Retest locked SDKs"
          text={retestCoverage.command}
        />
      </details>
      <div className={s.panel}>
        {retestQueue.map((r) => (
          <details key={r.id} className={s.queue}>
            <summary>
              <strong>
                {r.sdk} <code>{r.version}</code>
              </strong>
              <span>
                {r.projects.length}{" "}
                {r.projects.length === 1 ? "project" : "projects"}
              </span>
              <span>
                {r.single} single · {r.multiple} multi-version
              </span>
              <small>
                {r.review
                  ? "Reviewed · " + r.review.v2 + " V2"
                  : "Awaiting retest"}
              </small>
            </summary>
            <div id={r.id} className={s.queueBody}>
              <h3>
                {r.sdk}@{r.version}
              </h3>
              {r.review && (
                <a href={r.review.href}>
                  Reviewed {r.review.testedAt.slice(0, 10)} · {r.review.v2} V2 ·{" "}
                  {r.review.controls} controls ↑
                </a>
              )}
              {r.sdk === reader.sdk &&
                r.version === reader.version &&
                r.projects.some(
                  (p) => p.repo === reader.repo && p.commit === reader.commit,
                ) && (
                  <a href="#allbridge-comparison">
                    Compare Allbridge decoders →
                  </a>
                )}
              {r.inMatrix && (
                <a href="/interop/#release-matrix">In release matrix ↑</a>
              )}
              <p>
                Run in a clean SolPQ checkout without credentials. This tests
                the SDK alongside npm latest and the pinned references. Open a
                project to test the application separately.
              </p>
              <Command
                block
                label={"Retest " + r.sdk + "@" + r.version}
                text={r.command}
              />
              {r.projects.map((p) => (
                <a key={p.repo} href={p.href}>
                  {p.repo}{" "}
                  <small>
                    {p.status === "single"
                      ? "Single version"
                      : "Multiple versions"}{" "}
                    →
                  </small>
                </a>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
