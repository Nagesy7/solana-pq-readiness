import CopyReadiness from "./CopyReadiness";
import TableScroll from "./TableScroll";
import {
  decisionTopics,
  rate,
  readiness,
  readerSummary,
  readinessCopy,
  resultLabels,
  type ResultKind,
} from "../lib/readiness";
import styles from "./DecisionDashboard.module.css";

function Status({ kind }: { kind: ResultKind }) {
  return (
    <span className={styles.status} data-kind={kind}>
      {resultLabels[kind]}
    </span>
  );
}

export function ReaderEvidence() {
  const model = readiness;
  return (
    <div className={styles.evidence}>
      <a
        className={styles.result}
        href="/?track=runtime&runtime=PASSED#repositories"
      >
        {readerSummary(model.readers.success)}
      </a>
      <a className="report-summary" href="#software">
        <span className="summary-title">
          <strong>All {model.readers.eligible} eligible readers</strong>
          <span aria-hidden="true">↓</span>
        </span>
        {(
          [
            ["Direct pass", model.readers.passed],
            ["Direct failure", model.readers.failed],
            ["Indexed dependency evidence", model.readers.indirect],
            ["Untested", model.readers.untested],
            ["Stale", model.readers.stale],
          ] as const
        ).map(([label, count]) => (
          <span
            className="summary-row"
            key={label}
            hidden={count === 0 && model.readers.eligible > 0}
          >
            {label}
            <span className="summary-bar" aria-hidden="true">
              <i
                style={{
                  width:
                    (model.readers.eligible
                      ? (100 * count) / model.readers.eligible
                      : 0) + "%",
                }}
              />
            </span>
            <b>{count}</b>
            <span className="summary-share">
              {model.readers.eligible
                ? (count / model.readers.eligible).toLocaleString("en-US", {
                    style: "percent",
                    maximumFractionDigits: 1,
                  })
                : "No data"}
            </span>
          </span>
        ))}
      </a>
      <div className={styles.utilities}>
        <CopyReadiness text={readinessCopy(model)} />
        <a href="/readiness.json">Readiness JSON</a>
      </div>
    </div>
  );
}

export function DecisionLinks() {
  const model = readiness;
  return (
    <>
      <div className={styles.heading}>
        <h2>Readiness evidence</h2>
        <a href="#repositories">Compare repositories</a>
      </div>
      <ul className={styles.metrics}>
        <li>
          <a href="#network">
            <span>Network · Edgenet</span>
            <strong>V2 {model.network.typed?.value ?? "unknown"}</strong>
            <span>
              {model.network.typed?.observedAt ?? "No dated observation"} · View
              cluster gates ↓
            </span>
          </a>
        </li>
        <li>
          <a href="#software">
            <span>Kit and web3.js · V2</span>
            <strong>{model.software.stable.display} stable</strong>
            <span>{model.software.preview.display} previews passed ↓</span>
          </a>
        </li>
        <li>
          <a href="#journeys">
            <span>Wallet transfer</span>
            <strong>Signing untested</strong>
            <span>See the blocked flow ↓</span>
          </a>
        </li>
        <li>
          <a href="#adoption">
            <span>Mainnet PQ share</span>
            <strong>Unknown</strong>
            <span>See measured use ↓</span>
          </a>
        </li>
      </ul>
    </>
  );
}

export default function DecisionDashboard() {
  const model = readiness;
  const topics = decisionTopics(model);
  const passing = model.readers.rows.filter(
    (row) => row.kind === "direct_pass",
  );
  return (
    <div className={styles.board}>
      <section
        className={styles.section}
        id="network"
        aria-labelledby="network-heading"
      >
        <h2 id="network-heading">Which clusters support V2?</h2>
        <p>
          Edgenet gates describe which formats the cluster accepts. Mainnet
          adoption needs separate observations. {topics.network.detail}{" "}
          <a href="/roadmap/#upgrade-progress">Explore the roadmap</a>
        </p>
        <details>
          <summary>Protocol proposals and client implementations</summary>
          <TableScroll>
            <table className={styles.table}>
              <caption>
                Protocol map generated {model.protocolGeneratedAt}. Targets come
                from the public roadmap.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col">Target</th>
                  <th scope="col">Specification</th>
                  <th scope="col">Activation</th>
                  <th scope="col">Observed use</th>
                </tr>
              </thead>
              <tbody>
                {model.network.capabilities.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      {row.specHref ? (
                        <a href={row.specHref}>
                          {row.id} {row.name}
                        </a>
                      ) : (
                        row.id + " " + row.name
                      )}
                    </th>
                    <td>{row.target}</td>
                    <td>
                      {row.spec}
                      {row.implementations.map((item) => (
                        <div key={item.client}>
                          {item.href ? (
                            <a href={item.href}>
                              {item.client} · {item.status}
                            </a>
                          ) : (
                            item.client + " · " + item.status
                          )}
                        </div>
                      ))}
                    </td>
                    <td>
                      {row.activation.map((item) => (
                        <div key={item.cluster}>
                          {item.href ? (
                            <a href={item.href}>
                              {item.cluster} · {item.value} · {item.observedAt}
                            </a>
                          ) : (
                            "Unknown"
                          )}
                        </div>
                      ))}
                    </td>
                    <td>{row.observedUse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </details>
        <TableScroll earlyFocus>
          <table className={styles.table}>
            <caption>
              Cluster gates checked {model.network.gatesChecked}
            </caption>
            <thead>
              <tr>
                {["Feature", "Mainnet", "Testnet", "Devnet", "Edgenet"].map(
                  (name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {model.network.clusterGates
                .filter((row) => /8 KB|V2/.test(row.name))
                .map((row) => (
                  <tr key={row.name}>
                    <th scope="row">{row.name}</th>
                    <td>{row.mainnet}</td>
                    <td>{row.testnet}</td>
                    <td>{row.devnet}</td>
                    <td>{row.edgenet}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </TableScroll>
        <h3>Validators</h3>
        <p>
          Client registry checked {model.network.validators.checkedAt} at slot{" "}
          {model.network.validators.slot}. Indexed stake{" "}
          {model.network.validators.indexedStakePct}%. Unknown or unlisted
          gossip share {model.network.validators.unknownStakePct}%.{" "}
          {model.network.validators.proxyLimit}
        </p>
        <details>
          <summary>Inspect client stake and Edgenet builds</summary>
          <TableScroll>
            <table className={styles.table}>
              <caption>
                Named clients by gossip ID. Stake is not a version check.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Client</th>
                  <th scope="col">Stake</th>
                  <th scope="col">Validators</th>
                  <th scope="col">Version</th>
                </tr>
              </thead>
              <tbody>
                {model.network.validators.clients
                  .filter((client) => client.stakePct > 0)
                  .map((client) => (
                    <tr key={client.name}>
                      <th scope="row">{client.name}</th>
                      <td>{client.stakePct}%</td>
                      <td>{client.validators}</td>
                      <td>{client.version}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </TableScroll>
          <p className={styles.note}>
            Edgenet deployment observed{" "}
            {model.network.validators.edgenet.observedAt}:{" "}
            {model.network.validators.edgenet.nodes} nodes, genesis{" "}
            {model.network.validators.edgenet.genesis}.{" "}
            {model.network.validators.edgenet.builds
              .map(
                (build) =>
                  build.repo +
                  " at " +
                  build.commit.slice(0, 8) +
                  " (" +
                  build.relation +
                  "; indexed " +
                  build.indexedCommit.slice(0, 8) +
                  ")",
              )
              .join(". ")}
            . {model.network.validators.edgenet.limits[1]}{" "}
            <a href="/ecosystem/#validator-clients">Validator details</a>
          </p>
        </details>
      </section>

      <section
        className={styles.section}
        id="software"
        aria-labelledby="software-heading"
      >
        <h2 id="software-heading">Which builds passed?</h2>
        <p>
          Kit and web3.js V2 tests passed on {model.software.stable.display}{" "}
          stable builds and {model.software.preview.display} preview builds.{" "}
          <a href="/interop/#release-matrix">Compare releases</a>
        </p>
        <p>
          Tests count for {model.provenance.freshness.maxAgeDays} days as of{" "}
          {model.provenance.freshness.asOf?.slice(0, 10) ?? "an unknown date"}.
          Direct tests cover {model.readers.coverage.display} eligible readers.
          The same {model.readers.passed} readers passed in both counts. Among
          direct tests, {model.readers.success.display} passed. Across the full
          group, {model.readers.verified.display} passed V2. The larger group
          includes {model.readers.indirect} with dependency evidence in the
          index. <a href="/interop/#direct-readers">See scoped reader checks</a>
          .{" "}
          {model.sizes.kib12.readers.numerator === 1
            ? "One reads 12 KiB."
            : model.sizes.kib12.readers.numerator + " read 12 KiB."}
        </p>
        <details>
          <summary>Reader coverage by evidence and size</summary>
          <p>
            {model.readers.withoutTest.display} transaction projects lack a
            direct reader test in the index. {model.readers.noReader}{" "}
            transaction rows have no reader. {model.readers.sourceOnly} programs
            and tools follow the source-only track.
          </p>
          <p>
            {model.readers.blocked.display} eligible readers have a direct
            failure or a dependency blocker. These groups overlap at the{" "}
            {model.readers.indirect} readers classified as dependency-only in
            the index.
          </p>
          <TableScroll>
            <table className={styles.table}>
              <caption>
                Reader index by evidence type. 8 KiB, 12 KiB and signing stay
                separate.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Evidence</th>
                  <th scope="col">Rows</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{resultLabels.direct_pass}</th>
                  <td>{model.readers.passed}</td>
                </tr>
                <tr>
                  <th scope="row">{resultLabels.direct_fail}</th>
                  <td>{model.readers.failed}</td>
                </tr>
                <tr>
                  <th scope="row">{resultLabels.indirect}</th>
                  <td>{model.readers.indirect}</td>
                </tr>
                <tr>
                  <th scope="row">{resultLabels.untested}</th>
                  <td>{model.readers.untested}</td>
                </tr>
                <tr>
                  <th scope="row">Stale</th>
                  <td>{model.readers.stale}</td>
                </tr>
                <tr>
                  <th scope="row">8 KiB reader pass</th>
                  <td>{model.sizes.kib8.readers.display}</td>
                </tr>
                <tr>
                  <th scope="row">12 KiB reader pass</th>
                  <td>{model.sizes.kib12.readers.display}</td>
                </tr>
                <tr>
                  <th scope="row">Verified PQ signing or verification</th>
                  <td>{model.sizes.signing.display}</td>
                </tr>
              </tbody>
            </table>
          </TableScroll>
        </details>
        {passing.length > 0 && (
          <TableScroll>
            <table className={styles.table}>
              <caption>
                Passing readers by scanned revision and tested build.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Repository</th>
                  <th scope="col">Scanned</th>
                  <th scope="col">Tested artifact</th>
                  <th scope="col">Channel</th>
                  <th scope="col">12 KiB</th>
                </tr>
              </thead>
              <tbody>
                {passing.map((row) => (
                  <tr key={row.repo}>
                    <th scope="row">
                      <a href={row.href}>{row.repo}</a>
                    </th>
                    <td>{row.scannedSha.slice(0, 8)}</td>
                    <td>
                      {(row.testedRepo ?? "Unknown") +
                        " " +
                        (row.testedSha?.slice(0, 8) ?? row.version ?? "")}
                    </td>
                    <td>{row.channel ?? "Unknown"}</td>
                    <td>
                      <Status kind={row.kib12} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        <details>
          <summary>Inspect SDK, wallet, app and RPC results</summary>
          <TableScroll>
            <table className={styles.table}>
              <caption>
                Offline tests and Edgenet RPC observations by build and date.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Role</th>
                  <th scope="col">Build</th>
                  <th scope="col">Channel</th>
                  <th scope="col">Operation</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...model.software.sdk,
                  ...model.software.wallets,
                  ...model.software.apps,
                  ...model.software.rpc,
                ].map((row) => (
                  <tr key={row.role + row.name + row.version + row.operation}>
                    <th scope="row">{row.role}</th>
                    <td>
                      <a href={row.href}>
                        {row.name} · {row.version}
                      </a>
                      <div className={styles.note}>{row.note}</div>
                    </td>
                    <td>
                      {row.channel}
                      <div>{row.testedAt?.slice(0, 10) ?? "No test"}</div>
                    </td>
                    <td>{row.operation}</td>
                    <td>
                      <Status kind={row.kind} />
                      {row.total !== null
                        ? " · " + rate(row.passed ?? 0, row.total).display
                        : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </details>
      </section>

      <section
        className={styles.section}
        id="journeys"
        aria-labelledby="journeys-heading"
      >
        <h2 id="journeys-heading">Where does the transfer stop?</h2>
        <p>{topics.journeys.detail}</p>
        {model.journeys.map((journey) => (
          <details key={journey.id}>
            <summary>{journey.name}</summary>
            <h3>
              <a href={journey.href}>{journey.name}</a>
            </h3>
            <p>
              {journey.cluster}
              {journey.genesis ? " · genesis " + journey.genesis : ""} ·{" "}
              {journey.mode}
              {journey.testedAt ? " · " + journey.testedAt : ""}.{" "}
              {journey.verified
                ? "Verified journey."
                : "Not a verified journey."}{" "}
              First blocker: {journey.firstBlocker}
            </p>
            <TableScroll>
              <table className={styles.table}>
                <caption>{journey.name} steps</caption>
                <thead>
                  <tr>
                    <th scope="col">Step</th>
                    <th scope="col">Result</th>
                    <th scope="col">Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {journey.steps.map((step) => (
                    <tr key={step.name}>
                      <th scope="row">{step.name}</th>
                      <td>
                        <Status kind={step.kind} />
                      </td>
                      <td>{step.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </details>
        ))}
        <h3>What to retest</h3>
        <ul className={styles.links}>
          {model.blockers.next.map((item) => (
            <li key={item.audience}>
              <a href={item.href}>
                {item.audience}:{" "}
                {item.audience === "Project owner"
                  ? `${model.readers.indirect} scored readers have dependency evidence in the index. Check the index entry for your project.`
                  : item.text}
              </a>
            </li>
          ))}
        </ul>
        <p className={styles.note}>
          Retest queue: {model.blockers.memberships} memberships across{" "}
          {model.blockers.revisions} unique repository revisions. Memberships
          count engineering tasks.{" "}
          <a href="/interop/#retest-queue">Open the retest queue</a>
        </p>
      </section>

      <section
        className={styles.section}
        id="adoption"
        aria-labelledby="adoption-heading"
      >
        <h2 id="adoption-heading">What do we know about adoption?</h2>
        <p>{topics.adoption.detail}</p>
        <TableScroll earlyFocus>
          <table className={styles.table}>
            <caption>Measured observations with dates and clusters.</caption>
            <thead>
              <tr>
                <th scope="col">Observation</th>
                <th scope="col">Value</th>
                <th scope="col">When</th>
                <th scope="col">Cluster</th>
              </tr>
            </thead>
            <tbody>
              {model.adoption.measured.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td>
                    {row.value}
                    {"note" in row && row.note ? ". " + row.note : ""}
                  </td>
                  <td>{row.observedAt ?? "Unknown"}</td>
                  <td>{row.cluster}</td>
                </tr>
              ))}
              {model.adoption.unknown.map((name) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>Unknown</td>
                  <td>Unavailable</td>
                  <td>Not observed</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={styles.note}>
          {model.adoption.modeled}{" "}
          <a href="/research/#mainnet-week">See the modeled mainnet sample</a>.
        </p>
        <p className={styles.note}>
          {model.scoring.note} <a href="#scoring">How scores work</a>
        </p>
      </section>
    </div>
  );
}
