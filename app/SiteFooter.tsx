import { navigationGroups as groups } from "../lib/navigation";
import { nykX, source, vardek, vardekX } from "../lib/site";
import type { IndexKind } from "../lib/audit";
import scoreboard from "../data/scoreboard.json";
import constellation from "../data/constellation.json";
import Icon from "./Icon";
import s from "./SiteFooter.module.css";

export default function SiteFooter({
  kind,
  page,
}: {
  kind: IndexKind;
  page?: string;
}) {
  const pq = kind === "pq";
  const snapshot = pq ? scoreboard : constellation;
  const external = <Icon size={14} path="M6 18 18 6M6 6h12v12" />;
  return (
    <footer className={"site-footer " + s.footer}>
      <div className={s.directory}>
        <div className={s.identity}>
          <p className={s.eyebrow}>SolPQ / A product of Vardek</p>
          <p className={s.statement}>
            Solana upgrade
            <br />
            readiness.
          </p>
          <p>
            Track post-quantum compatibility and test your project against
            Solana upgrades.
          </p>
          <a className={s.start} href={page === "/" ? "#start" : "/#start"}>
            Check a repository <Icon path="M4 12h16m-6-6 6 6-6 6" />
          </a>
        </div>
        {Object.entries(groups).map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <strong>{title}</strong>
            {links.map(([label, href]) => (
              <a
                key={href}
                href={href}
                aria-current={page === href ? "page" : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
        ))}
        <nav aria-label="Data and source">
          <strong>Data &amp; source</strong>
          <a href={pq ? "/data.json" : "/constellation.json"}>
            {pq ? "Audit" : "Constellation"} JSON
          </a>
          <a href="/infrastructure.json">Graph JSON</a>
          <a
            href={
              source + "/blob/main/" + (pq ? "audit" : "constellation") + ".py"
            }
          >
            Scoring source
          </a>
          {pq && <a href="https://ratum.xyz">Ratum ELF Index</a>}
        </nav>
        <nav aria-label="Vardek and contact">
          <strong>Connect</strong>
          <a href={source}>GitHub {external}</a>
          <a href={vardekX}>@vardek_xyz {external}</a>
          <a href={nykX}>@nykdotdev {external}</a>
          <a href={vardek + "/contact"}>Contact {external}</a>
        </nav>
      </div>
      <a className={s.lockup} href={vardek}>
        <img
          src="/brand/vardek-logo-white.svg"
          width="3528"
          height="760"
          loading="lazy"
          alt="Vardek"
        />
      </a>
      <a className={s.snapshot} href={pq ? "/" : "/constellation/"}>
        <span>
          {pq ? "SolPQ" : "Constellation"} index · {snapshot.total_repos} repos
        </span>
        <span>
          Avg {snapshot.avg_score} · Scanned {snapshot.audit_date}
        </span>
        <Icon size={14} path="M4 12h16m-6-6 6 6-6 6" />
      </a>
      <div className={s.base}>
        <small>© {snapshot.generated_at.slice(0, 4)} Vardek</small>
        <a href={vardek + "/legal"}>Legal &amp; disclosures</a>
        <a href="#content" className={s.top}>
          Back to top <Icon path="M12 20V4m-6 6 6-6 6 6" />
        </a>
      </div>
    </footer>
  );
}
