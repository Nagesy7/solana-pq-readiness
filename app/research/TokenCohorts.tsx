"use client";

import { useState, type CSSProperties } from "react";
import data from "../../public/token-cohorts.json";

import { ProviderByline } from "./ProviderCredits";
import s from "./TokenCohorts.module.css";

type Rate = { count: number; over12288: number; rate: number | null };
type View =
  | "observed"
  | "signerVersionOutcome"
  | "signerVersionOutcomeAndFirstTokenInstruction";

const fmt = (n: number) => n.toLocaleString("en-US");
const percent = (n: number | null) =>
  n === null ? "—" : (n * 100).toFixed(2) + "%";

const labels: Record<View, string> = {
  observed: "Observed mix",
  signerVersionOutcome: "Match signer, version and outcome",
  signerVersionOutcomeAndFirstTokenInstruction: "Also match first instruction",
};

function RateBar({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: number | null;
  detail: string;
  tone: "early" | "late";
}) {
  const width = Math.min(100, (value ?? 0) * 100);
  return (
    <div className={s.rate}>
      <div className={s.rateHead}>
        <span>{label}</span>
        <strong>{percent(value)}</strong>
      </div>
      <div className={s.bar} data-tone={tone} aria-hidden="true">
        <i style={{ "--value": width + "%" } as CSSProperties} />
      </div>
      <small>{detail}</small>
    </div>
  );
}

export default function TokenCohorts() {
  const [view, setView] = useState<View>("observed");
  const early = data.windows.early.rows;
  const late = data.windows.late.rows;
  const matched = view === "observed" ? null : data.matchedDirectToken[view];
  const earlyRate = matched?.weighted_early_rate ?? early.direct_token.rate;
  const lateRate = matched?.weighted_late_rate ?? late.direct_token.rate;
  const earlyDetail = matched
    ? `${fmt(matched.matched_mass)} weighted matched rows per side`
    : `${fmt(early.direct_token.over12288)} / ${fmt(early.direct_token.count)} direct Token-2022 transactions`;
  const lateDetail = matched
    ? `${fmt(matched.matched_mass)} weighted matched rows per side`
    : `${fmt(late.direct_token.over12288)} / ${fmt(late.direct_token.count)} direct Token-2022 transactions`;
  const rows: Array<[string, Rate, Rate]> = [
    ["Direct Token-2022", early.direct_token, late.direct_token],
    [
      "Four signers · first Burn",
      early.direct_token_first_burn_four_signers,
      late.direct_token_first_burn_four_signers,
    ],
    [
      "Other direct shapes",
      early.direct_token_other_shapes,
      late.direct_token_other_shapes,
    ],
    [
      "Also calls another tracked program",
      early.direct_token_overlap,
      late.direct_token_overlap,
    ],
  ];
  const summary = matched
    ? `${labels[view]}. ${fmt(matched.matched_mass)} matched rows per side, covering ${percent(matched.early_matched_share)} of the earlier direct-call sample and ${percent(matched.late_matched_share)} of the later one.`
    : `Observed direct Token-2022 mix. ${fmt(early.direct_token.count)} earlier and ${fmt(late.direct_token.count)} later transactions.`;

  return (
    <section
      id="token-cohorts"
      className={`replay-section bench-section ${s.root}`}
      aria-labelledby="token-cohorts-title"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">Dec 26, 2026 · Direct calls</div>
          <h2 id="token-cohorts-title">What changed in Token-2022 overflow?</h2>
          <p className="sim-sub">
            Compare 100 finalized blocks from 21:48–22:06 UTC with 100 from
            23:18–23:36 UTC. We modeled all signers at the 12 KiB limit.
          </p>
        </div>
        <a className="replay-repo-btn" href="/token-cohorts.json">
          Download aggregates (JSON) ↗
        </a>
      </div>
      <ProviderByline dataset="/token-cohorts.json" />
      <div className={s.controls} role="group" aria-label="Cohort comparison">
        {(Object.keys(labels) as View[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={view === key}
            onClick={() => setView(key)}
          >
            {labels[key]}
          </button>
        ))}
      </div>
      <p className={s.live} aria-live="polite">
        {summary}
      </p>
      <div className={s.chart}>
        <RateBar
          label="Earlier sample"
          value={earlyRate}
          detail={earlyDetail}
          tone="early"
        />
        <RateBar
          label="Later sample"
          value={lateRate}
          detail={lateDetail}
          tone="late"
        />
      </div>
      {view === "observed" ? (
        <p className={s.callout}>
          <strong>
            {fmt(late.direct_token_first_burn_four_signers.over12288)} of{" "}
            {fmt(late.direct_token.over12288)}
          </strong>{" "}
          later overflows had four signers and Burn as the first direct
          Token-2022 instruction. That shape was absent from the earlier sample.
        </p>
      ) : (
        <p className={s.callout}>
          {view === "signerVersionOutcome"
            ? "Matching signer count, version and outcome still groups different instructions together. The four-signer Burn shape has no earlier counterpart of its own."
            : "Requiring the same first Token-2022 instruction and position excludes the four-signer Burn shape because it had no earlier counterpart."}{" "}
          Matching describes the retained traffic mix. It does not identify a
          program change.
        </p>
      )}
      <details className={s.breakdown}>
        <summary>Compare original counts by transaction shape</summary>
        <table aria-label="Token-2022 sampled shapes">
          <thead>
            <tr>
              <th scope="col">Over 12 KiB / total</th>
              <th scope="col">Earlier</th>
              <th scope="col">Later</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, before, after]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                {[before, after].map((r, i) => (
                  <td key={i}>
                    {r.count ? (
                      <>
                        {fmt(r.over12288)} / {fmt(r.count)}
                        <small>{percent(r.rate)}</small>
                      </>
                    ) : (
                      "Absent"
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="replay-footnote">
          Rows can overlap. We identified Burn by the first byte of the first
          direct Token-2022 instruction. That tag cannot tell us which
          signatures were required. We chose the samples after observing the
          rise.
        </p>
      </details>
    </section>
  );
}
