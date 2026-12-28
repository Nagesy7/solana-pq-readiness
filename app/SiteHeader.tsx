import "./navigation.css";
import type { IndexKind } from "../lib/audit";
import { indexSections, reportPages, type ReportPath } from "../lib/sections";
import { siteName } from "../lib/site";
import pq from "../data/scoreboard.json";
import constellation from "../data/constellation.json";
import { navigationGroups } from "../lib/navigation";
import Icon from "./Icon";
import QuickSearch from "./QuickSearch";
import Mark from "./Mark";
import SectionMenu from "./SectionMenu";
import styles from "./SiteHeader.module.css";

type Page = "missing" | IndexKind | "report" | "demo" | ReportPath;
const primary: ReportPath[] = [
  "/sync/",
  "/interop/",
  "/research/",
  "/pulse/",
  "/developers/",
  "/roadmap/",
  "/ecosystem/",
  "/transactions/",
];
const symbols = {
  Readiness: "M3 19V9m6 10V4m6 15v-7m6 7V6",
  Network:
    "M7 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm14 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM14 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7 6h10M6 8l5 8m7-8-5 8",
  Build: "m7 6-6 6 6 6m10-12 6 6-6 6m-4-14-2 16",
};
const indexPaths = {
  pq: "/",
  constellation: "/constellation/",
  demo: "/demo/",
} as const;
function pageLinks(
  page: Page,
  hasConstellation: boolean,
): Record<string, string> {
  if (page === "missing") return {};
  if (page === "report")
    return {
      "Post-quantum checks": "#content",
      "PQ evidence": "#pq-evidence",
      "Next steps": "#next-steps",
      "What changed": "#changes",
      ...(hasConstellation ? { "Constellation checks": "#constellation" } : {}),
      "PQ scoring rules": "/#scoring",
      "PQ repositories": "/#repositories",
      "Constellation repositories": "/constellation/#repositories",
    };
  if (page === "demo")
    return {
      ...indexSections["/demo/"],
      "SDK on GitHub": "https://github.com/0xNyk/solana-pq-sdk-stack",
    };
  if (page === "pq" || page === "constellation")
    return { Overview: "#content", ...indexSections[indexPaths[page]] };
  return Object.fromEntries(
    Object.entries(reportPages[page].sections).map(([id, label]) => [
      label,
      "#" + id,
    ]),
  );
}
export default function SiteHeader({
  page,
  hasConstellation = false,
  sections,
}: {
  page: Page;
  hasConstellation?: boolean;
  sections?: Record<string, string>;
}) {
  const current =
    page === "pq" || page === "constellation" || page === "demo"
      ? indexPaths[page]
      : page;
  const local = Object.entries(sections ?? pageLinks(page, hasConstellation));
  const isReport =
    page !== "report" &&
    page !== "missing" &&
    page !== "demo" &&
    page !== "pq" &&
    page !== "constellation";
  const reports =
    isReport && !primary.includes(page) ? [page, ...primary] : primary;
  const label = isReport
    ? reportPages[page].name
    : page === "report"
      ? "Repository"
      : page === "demo"
        ? "Wallet demo"
        : page === "missing"
          ? ""
          : page === "pq"
            ? "Post-quantum"
            : "Constellation";
  return (
    <header className={styles.header}>
      <a href="#content" className={styles.skip}>
        Skip to content
      </a>
      <div
        className={styles.inner}
        data-index={page === "pq" || page === "constellation"}
      >
        <a
          className={styles.brand}
          href="/"
          aria-label={"solpq.xyz, " + siteName + " by Vardek"}
        >
          <Mark size={30} />
          <span>
            solpq.xyz<small>by Vardek</small>
          </span>
        </a>
        <span className={styles.context}>{label}</span>
        <nav className={styles.indexes} aria-label="Readiness indexes">
          <a
            href="/"
            aria-label={`Post-quantum readiness, average score ${pq.avg_score} of 100`}
            title="Post-quantum readiness"
            aria-current={page === "pq" ? "page" : undefined}
          >
            <span>Post-quantum</span>
            <span className={styles.short}>PQ</span> <b>{pq.avg_score}</b>
          </a>
          <a
            href="/constellation/"
            aria-label={`Constellation readiness, average score ${constellation.avg_score} of 100`}
            aria-current={page === "constellation" ? "page" : undefined}
          >
            Constellation <b>{constellation.avg_score}</b>
          </a>
        </nav>
        <nav className={styles.pages} aria-label="Reports">
          {reports.map((path) => (
            <a
              key={path}
              data-extra={
                ["/roadmap/", "/ecosystem/", "/transactions/"].includes(path) ||
                undefined
              }
              data-core={
                ["/sync/", "/interop/", "/developers/"].includes(path) ||
                undefined
              }
              href={path}
              aria-current={
                page === path ? (sections ? "location" : "page") : undefined
              }
            >
              {reportPages[path].name}
            </a>
          ))}
        </nav>
        <QuickSearch />
        <SectionMenu>
          <div className={styles.menuPages}>
            {Object.entries(navigationGroups).map(([title, links]) => (
              <div key={title}>
                <b>
                  <Icon
                    size={16}
                    path={symbols[title as keyof typeof symbols]}
                  />
                  {title}
                </b>
                <div>
                  {links.map(([name, href]) => (
                    <a
                      key={href}
                      href={href}
                      aria-current={current === href ? "page" : undefined}
                    >
                      {name}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {local.length > 0 && (
            <div className={styles.directory}>
              <b>On this page · {label}</b>
              <div>
                {local.map(([name, href], i) => (
                  <a key={href} href={href}>
                    <span aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {name}
                  </a>
                ))}
              </div>
            </div>
          )}
          <div className={styles.shortcuts}>
            {page !== "pq" && (
              <a href="/#start">
                <Icon path="M12 5v14M5 12h14" />
                Check a repository
              </a>
            )}
            {page !== "/transactions/" && (
              <a href="/transactions/#simulator">
                <Icon path="M3 7h18v10H3zM7 7v4m5-4v3m5-3v4" />
                Size simulator
              </a>
            )}
            {page !== "/developers/" && (
              <a href="/developers/#ci-check">
                <Icon path={symbols.Build} />
                Generate CI
              </a>
            )}
          </div>
        </SectionMenu>
      </div>
    </header>
  );
}
