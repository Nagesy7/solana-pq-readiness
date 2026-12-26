import { progress } from "../../lib/progress";
import s from "./progress.module.css";

const labels: Record<string, string> = {
  PASSED: "Passed V2",
  FAILED: "Failed V2",
  PARTIAL: "Partial V2",
  LIBRARY: "Library failed",
  UNTESTED: "Untested",
  NO_READER: "No reader",
};

export default function Progress() {
  const {
    cohorts,
    transactionProjects,
    directTests,
    sourceOnly,
    lockedVersions,
    validators,
  } = progress;
  return (
    <section id="pq-progress" aria-labelledby="progress-heading">
      <div className={s.title}>
        <h2 id="progress-heading">Post-quantum progress</h2>
        <span>Index · {progress.indexedAt.slice(0, 10)} UTC</span>
      </div>
      <p>
        {directTests} of {transactionProjects} transaction projects have direct
        V2 test results. A library failure leaves the application untested. We
        score {sourceOnly} programs and tools separately.
      </p>
      <div className={s.bar} aria-hidden="true">
        {cohorts.map(({ status, count }) => (
          <i key={status} data-status={status} style={{ flex: count }} />
        ))}
      </div>
      <div className={s.groups}>
        {cohorts.map(({ status, count, href }) => (
          <a key={status} href={href} data-status={status}>
            <span>{labels[status]}</span>
            <strong>{count}</strong>
          </a>
        ))}
      </div>
      <div className={s.steps}>
        <a href={lockedVersions.href}>
          <strong>SDK retests ↗</strong>
          <span>
            {lockedVersions.reviewed} of {lockedVersions.total} locked versions
            reviewed across {lockedVersions.projects} projects.{" "}
            {lockedVersions.allV2Passed} passed all V2 fixtures.
          </span>
        </a>
        <a href="/interop/#resolved-dependencies">
          <strong>Application tests ↗</strong>
          <span>
            Check the version a project imports and copy its retest plan.
          </span>
        </a>
        <a href={validators.href}>
          <strong>{validators.cluster} builds ↗</strong>
          <span>
            {validators.matchingSource} of {validators.builds} reported builds
            match the indexed source commit. Cluster record dated{" "}
            {validators.observedAt.slice(0, 10)}.
          </span>
        </a>
      </div>
    </section>
  );
}
