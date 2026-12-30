import {
  directReaders,
  directReaderCounts as counts,
  type ReaderProject,
} from "../../lib/interop-direct-readers";
import s from "./interop.module.css";

function Project({ project, revision, checks }: ReaderProject) {
  const blob = "https://github.com/" + project + "/blob/" + revision + "/";
  return (
    <li>
      <details className={s.readerProject}>
        <summary>{project}</summary>
        <p>
          Revision <code>{revision}</code>
        </p>
        {checks.map((check) => (
          <section key={check.scope}>
            <h3>{check.scope}</h3>
            <p>{check.limitations}</p>
            {check.size && <p>Size limit {check.size}.</p>}
            {check.forwarding && <p>{check.forwarding}</p>}
            {check.source.length ? (
              <ul aria-label="Pinned source">
                {check.source.map(({ path, start, end }) => (
                  <li key={path + "#" + start}>
                    <a href={blob + path + "#L" + start + "-L" + end}>
                      {path} (lines {start}
                      {start !== end && "–" + end})
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Source range unknown.</p>
            )}
            {check.observations && (
              <dl className={s.readerFixtures}>
                {check.observations.map(
                  ({ fixture, read, size, roundtrip }) => (
                    <div key={fixture}>
                      <dt>
                        {fixture.startsWith("v2-") ? "V2" : fixture} parent
                        fixture wire ·{" "}
                        {directReaders.fixtures[fixture].toLocaleString(
                          "en-US",
                        )}{" "}
                        B
                      </dt>
                      <dd>
                        {[read, size, roundtrip].filter(Boolean).join(" · ")}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            )}
          </section>
        ))}
      </details>
    </li>
  );
}

export default function DirectReaders({
  indexedTests,
  dependencyCount,
}: {
  indexedTests: number;
  dependencyCount: number;
}) {
  const groups = [
    { label: "Isolated readers", projects: directReaders.isolated },
    { label: "Partial evidence", projects: directReaders.partial },
    { label: "Blocked checks", projects: directReaders.blocked },
    { label: "Later Meteora additions", projects: directReaders.additions },
    {
      label: "Extra checks on original projects",
      projects: directReaders.additionalChecks,
    },
  ];
  return (
    <section
      className={s.block}
      id="direct-readers"
      aria-labelledby="direct-readers-title"
    >
      <div className={s.head}>
        <h2 id="direct-readers-title">Scoped transaction reader checks</h2>
        <a href="/interop.json">Interop JSON</a>
      </div>
      <p>
        <time dateTime={directReaders.observedAt}>December 28, 2026</time> ·
        Historical evidence. I could not repeat the isolated excerpts in this
        refresh because the repository lacks a complete replay harness. The
        original checks cover {counts.original} projects from the dependency
        inventory. The inventory now lists {dependencyCount} projects, including
        two later Meteora entries shown separately below. The index counts{" "}
        {indexedTests} direct tests under its own evidence rules.
      </p>
      <p>
        {directReaders.isolated.length} original projects supplied{" "}
        {counts.functions} isolated reader functions. Across four saved TxV2
        sizes, {counts.parseStops} of {counts.observations} observations stopped
        in parsing and {counts.sizeStops} stopped at size guards. For{" "}
        {counts.substitutedReplies} reply paths, a V2 fixture was substituted
        after the request specified v0 or v1. The other projects yielded{" "}
        {directReaders.partial.length} partial results and{" "}
        {directReaders.blocked.length} blocked checks.
      </p>
      <p>
        Each check covers the named function, helper or excerpt and its saved
        fixtures. Round-trip results compare the returned bytes from a codec or
        writer. Forwarding to a mock only establishes what reached the mock.
        Application behavior and mainnet acceptance remain unknown.
      </p>
      {groups.map(({ label, projects }) => (
        <details key={label} className={`${s.panel} ${s.readerGroup}`}>
          <summary>
            {label} · {projects.length}
          </summary>
          <ul>
            {projects.map((project) => (
              <Project key={project.project} {...project} />
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}
