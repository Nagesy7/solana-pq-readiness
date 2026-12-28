import { Start } from "./Start";
import type { Summary } from "../lib/audit";
import Methodology from "./Methodology";
import Icon from "./Icon";
import ReadinessMap from "./ReadinessMap";
import styles from "./ReadinessMap.module.css";

export default function Overview({
  rows,
  version,
  date,
  paper,
  children,
}: {
  rows: Summary[];
  version: string;
  date: string;
  paper?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="hero">
      <div className={paper ? styles.intro : styles.home}>
        <div>
          <div className="meta audit-date">
            {paper ? (
              <a href={paper}>New Constellation {version} ↗</a>
            ) : (
              <span>Edgenet {version}</span>
            )}
            <span id="date">Scanned {date}</span>
          </div>
          {paper ? (
            <>
              <h1>Constellation Readiness</h1>
              <p>
                Compare transaction fees, compute budgets and submission logic
                across {rows.length} Solana repositories.
              </p>
              <div className="hero-actions">
                <a href="#repositories">
                  Browse repositories <Icon path="M12 4v16m-6-6 6 6 6-6" />
                </a>
              </div>
              <div className={styles.resources}>
                <Methodology kind="constellation" version={version} />
              </div>
            </>
          ) : (
            <>
              <h1 id="repository-index">
                Solana <span>post-quantum</span> readiness index
              </h1>
              <p className={styles.dek}>
                Compare source checks and transaction tests across {rows.length}{" "}
                Solana repositories.
              </p>
              <div className={styles.actions}>
                <a href="#repository-search">Check a repository</a>
                <a href="#software">Tested software</a>
              </div>
              <div id="reader-breakdown">{children}</div>
            </>
          )}
        </div>
        {paper && <ReadinessMap rows={rows} />}
      </div>
    </div>
  );
}

export function RepositorySetup({
  rows,
  version,
}: {
  rows: Summary[];
  version: string;
}) {
  const sourceOnly = rows.filter((row) => row.source_only).length;
  return (
    <section className={styles.setup} aria-labelledby="setup-heading">
      <h2 id="setup-heading">Check a repository</h2>
      <Start rows={rows} />
      <label className={styles.disclosure}>
        <input type="checkbox" aria-controls="pq-map" />
        Repository map · {rows.length} projects
      </label>
      <ReadinessMap rows={rows} />
      <div className={styles.guidance}>
        <p>
          Find a report or get commands for a local check. We score{" "}
          <a className={styles.evidence} href="/?track=source#repositories">
            {sourceOnly} programs and tools
          </a>{" "}
          on source checks alone.
        </p>
        <div className={styles.resources}>
          <a href="/sync/">
            <Icon path="M5 5h14v14H5zM5 12h14M12 5v14" />
            Infrastructure
          </a>
          <a href="#add-to-your-repo">
            <Icon path="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />
            Add to your repo
          </a>
          <a href="#scoring">
            <Icon path="M4 19V9m8 10V4m8 15v-7" />
            <span className={styles.fullLabel}>How scoring works</span>
            <span className={styles.shortLabel}>Scoring</span>
          </a>
          <Methodology kind="pq" version={version} />
        </div>
      </div>
    </section>
  );
}
