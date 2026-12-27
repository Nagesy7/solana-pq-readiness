"use client";
import { useSyncLocation } from "../sync/useSyncLocation";
import { useCallback, useState } from "react";
import type { upgrades } from "../../lib/upgrades";
import s from "./Upgrades.module.css";

const categories = {
  latest: "Latest lock",
  other: "Other lock",
  multiple: "Multiple versions",
  unknown: "Unresolved",
};
const instructions: Record<string, string> = {
  "identify-import":
    "Identify which locked build the reader imports before comparing releases.",
  "resolve-lock":
    "Refresh the lockfile at this commit before choosing a build.",
  "replay-lock": "Replay the exact locked release first.",
  "verify-reader":
    "The locked SDK passed the fixtures. Verify the application reader.",
  "simulate-reader":
    "Test this build in an isolated checkout. Replay the application reader before upgrading.",
  "adapt-reader":
    "The isolated reader still failed after the SDK change. Review its decoding path.",
  "await-evidence":
    "No reviewed replacement passed every fixture without a regression.",
};
export default function Upgrades({ report }: { report: typeof upgrades }) {
  const [sdk, setSdk] = useState(report.families[0].sdk);
  const family = report.families.find((f) => f.sdk === sdk)!;
  const [repo, setRepo] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const ready = useSyncLocation(
    useCallback(
      (params: URLSearchParams) => {
        const requested = params.get("upgradeSdk");
        const selected = report.families.find((f) => f.sdk === requested);
        const project = params.get("upgradeRepo");
        const match = selected?.plans.find((p) => p.repo === project);
        setSdk(selected?.sdk ?? report.families[0].sdk);
        setRepo(match?.repo ?? "");
        setUnavailable(
          Boolean((requested && !selected) || (project && !match)),
        );
      },
      [report.families],
    ),
  );
  function select(nextSdk: string, nextRepo = "") {
    const url = new URL(location.href);
    url.searchParams.set("upgradeSdk", nextSdk);
    if (nextRepo) url.searchParams.set("upgradeRepo", nextRepo);
    else url.searchParams.delete("upgradeRepo");
    url.hash = "upgrade-paths";
    if (url.href !== location.href) history.pushState(history.state, "", url);
    setSdk(nextSdk);
    setRepo(nextRepo);
    setUnavailable(false);
  }
  const plan =
    family.plans.find((p) => p.repo === repo) ??
    family.plans.find((p) => p.candidate) ??
    family.plans[0];
  return (
    <section id="upgrade-paths" className={s.root}>
      <div className={s.head}>
        <h2>SDK upgrade paths</h2>
        <a href="/upgrades.json">Agent data (JSON) ↗</a>
      </div>
      <p>
        npm tags checked {report.observedAt.slice(0, 10)} UTC. The pinned
        regression baseline for {sdk} is {family.baseline}.
      </p>
      <div className={s.tabs} role="group" aria-label="SDK family">
        {report.families.map((f) => (
          <button
            type="button"
            aria-pressed={f.sdk === sdk}
            key={f.sdk}
            disabled={!ready}
            onClick={() => select(f.sdk)}
          >
            {f.sdk}
          </button>
        ))}
      </div>
      <div inert={!ready} aria-busy={!ready} className={s.box}>
        {family.channels.map((c) => (
          <div key={c.tag} className={s.row}>
            <div>
              <strong>
                {c.channel === "stable"
                  ? "Stable · latest"
                  : c.channel === "pq"
                    ? "PQ · " + c.tag
                    : c.tag === "experimental"
                      ? "Experimental"
                      : "Preview · " + c.tag}
              </strong>
              <code>{c.version}</code>
            </div>
            {c.href ? (
              <a href={c.href}>
                {c.testedAt?.slice(0, 10)} · Controls {c.controls} · V2 {c.v2} ↓
              </a>
            ) : (
              <a href="#release-retests">No reviewed replay ↓</a>
            )}
          </div>
        ))}
        {!family.channels.some((c) => c.channel === "pq") && (
          <div className={s.row}>
            No separate PQ tag found. Experimental builds can still support V2.
          </div>
        )}
      </div>
      <h3>Dependency adoption · {family.plans.length} projects</h3>
      <p>
        These are indexed projects flagged by a library test. Lockfiles show
        dependencies, not production usage.
      </p>
      <div className={s.chart}>
        {Object.entries(categories).map(([key, label]) => {
          const count = family.adoption[key as keyof typeof categories];
          return (
            <div key={key}>
              <span>{label}</span>
              <div aria-hidden="true">
                <i
                  style={{
                    width: (100 * count) / (family.plans.length || 1) + "%",
                  }}
                />
              </div>
              <b>{count}</b>
            </div>
          );
        })}
      </div>
      {unavailable && (
        <p role="status">
          This comparison is unavailable. Showing the default project for {sdk}.
        </p>
      )}
      {plan && (
        <div inert={!ready} aria-busy={!ready} className={s.box}>
          <div className={s.row}>
            <label htmlFor="upgrade-repo">Inspect a modeled SDK change</label>
            <select
              id="upgrade-repo"
              value={plan.repo}
              disabled={!ready}
              onChange={(e) => select(sdk, e.target.value)}
            >
              {family.plans.map((p) => (
                <option key={p.repo}>{p.repo}</option>
              ))}
            </select>
          </div>
          <div className={s.body} aria-live="polite">
            <strong>{plan.repo}</strong>
            <small>Locked · {plan.versions.join(", ") || "Unknown"}</small>
            {plan.comparisons.map((c) => (
              <div className={s.result} key={c.tag}>
                <code>
                  {c.tag} · {c.version}
                </code>
                <span>
                  {c.changed.filter((x) => x.change === "gain").length} gained ·{" "}
                  {c.changed.filter((x) => x.change === "loss").length} lost
                </span>
                {c.reader &&
                  ("versionRejections" in c.reader ? (
                    <div>
                      <strong>MetaMask fee check</strong>
                      <p>
                        Experimental Kit decoded all seven fixtures. The pinned
                        fee normalizer accepts only legacy and V0 messages. Its
                        version check rejected {c.reader.versionRejections}/
                        {c.reader.total} V2 fixtures and the V1 fixture. Fee
                        calculation and signing remain untested.
                      </p>
                      <a href={c.reader.href}>
                        Inspect the pinned version check ↗
                      </a>
                    </div>
                  ) : (
                    <a href={c.reader.href}>Isolated reader results ↓</a>
                  ))}
              </div>
            ))}
            <p>
              {plan.candidate && <strong>Test {plan.candidate}. </strong>}
              {instructions[plan.action]}
            </p>
            <small>
              Gains and losses compare seven saved SDK fixtures. Application
              compatibility remains unverified.
            </small>
            {plan.separateReader && (
              <p>
                {plan.separateReader.next}{" "}
                <a href={plan.separateReader.href}>Inspect the Kit reader ↓</a>
              </p>
            )}
            <div className={s.actions}>
              <a href={plan.href}>Open the project retest plan →</a>
              <a href={plan.upgradeHref}>Comparison permalink</a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
