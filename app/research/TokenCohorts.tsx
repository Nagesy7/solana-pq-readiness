"use client";

import { useState, type CSSProperties } from "react";
import data from "../../public/token-cohorts.json";
import concentration from "../../replay/laserstream/fixtures/token-concentration.json";

import { ProviderByline } from "./ProviderCredits";
import s from "./TokenCohorts.module.css";

type Rate = { count: number; over12288: number; rate: number | null };
type View =
  | "observed"
  | "signerVersionOutcome"
  | "signerVersionOutcomeAndFirstTokenInstruction"
  | "blockSensitivity";

const fmt = (n: number) => n.toLocaleString("en-US");
const percent = (n: number | null) =>
  n === null ? "—" : (n * 100).toFixed(2) + "%";

const labels: Record<View, string> = {
  observed: "Observed mix",
  signerVersionOutcome: "Match signer, version and outcome",
  signerVersionOutcomeAndFirstTokenInstruction: "Also match first instruction",
  blockSensitivity: "Block sensitivity",
};

const sampleLabels = {
  early: "Earlier",
  late: "Later",
  third: "Third",
} as const;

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
  const [top, setTop] = useState<"1" | "5" | "10">("5");
  const early = data.windows.early.rows;
  const late = data.windows.late.rows;
  const sensitivity = view === "blockSensitivity";
  const matched =
    view === "observed" || sensitivity ? null : data.matchedDirectToken[view];
  const earlyRate = matched
    ? matched.weighted_early_rate
    : early.direct_token.rate;
  const lateRate = matched
    ? matched.weighted_late_rate
    : late.direct_token.rate;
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
            {sensitivity
              ? "Compare three fixed samples of 100 finalized blocks. We modeled all signers at the 12 KiB limit."
              : "Compare 100 finalized blocks from 21:48–22:06 UTC with 100 from 23:18–23:36 UTC. We modeled all signers at the 12 KiB limit."}
          </p>
        </div>
        <a
          className="replay-repo-btn"
          href={
            sensitivity ? "/token-concentration.json" : "/token-cohorts.json"
          }
        >
          {sensitivity ? "Block data (JSON)" : "Download aggregates (JSON)"} ↗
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
      {sensitivity ? (
        <div className={s.sensitivity} aria-live="polite">
          <div className={s.sensitivityHead}>
            <div>
              <p>Fixed 100-block samples</p>
              <h3>How sensitive is each rate to one block?</h3>
            </div>
            <div
              className={s.topControls}
              role="group"
              aria-label="Blocks ranked by overflow count"
            >
              {(["1", "5", "10"] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={top === count}
                  onClick={() => setTop(count)}
                >
                  Top {count}
                </button>
              ))}
            </div>
          </div>
          <p className={s.sensitivityIntro}>
            Remove each sampled block in turn from both the direct-call and
            overflow counts. Each range shows the resulting rates. The bars show
            the share of overflows in the blocks with the most overflows.
          </p>
          <div className={s.samples}>
            {Object.entries(concentration.samples).map(([key, sample]) => {
              const share = sample.over12288
                ? (sample.overflowsInTopBlocks[top] / sample.over12288) * 100
                : 0;
              return (
                <article key={key} className={s.sample}>
                  <div className={s.sampleHead}>
                    <span>
                      {sampleLabels[key as keyof typeof sampleLabels]} sample
                    </span>
                    <strong>{percent(sample.overflowRate)}</strong>
                  </div>
                  <p>
                    {fmt(sample.over12288)} / {fmt(sample.direct)} direct
                    transactions over 12 KiB
                  </p>
                  <dl>
                    <div>
                      <dt>Omit one block</dt>
                      <dd>
                        {percent(sample.leaveOneBlockOutRate.min)}–
                        {percent(sample.leaveOneBlockOutRate.max)}
                      </dd>
                    </div>
                    <div>
                      <dt>
                        Top {top} {top === "1" ? "block" : "blocks"}
                      </dt>
                      <dd>
                        {fmt(sample.overflowsInTopBlocks[top])} of{" "}
                        {fmt(sample.over12288)} · {share.toFixed(1)}%
                        <div
                          className={s.bar}
                          aria-hidden="true"
                          data-tone="late"
                        >
                          <i
                            style={{ "--value": share + "%" } as CSSProperties}
                          />
                        </div>
                      </dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
          <p className={s.sensitivityNote}>
            This is a fixed-sample sensitivity check, not a confidence interval.
            The third sample was selected after the earlier comparison.
          </p>
        </div>
      ) : (
        <>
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
        </>
      )}
      {!sensitivity &&
        (view === "observed" ? (
          <p className={s.callout}>
            <strong>
              {fmt(late.direct_token_first_burn_four_signers.over12288)} of{" "}
              {fmt(late.direct_token.over12288)}
            </strong>{" "}
            later overflows had four signers and Burn as the first direct
            Token-2022 instruction. That shape was absent from the earlier
            sample.
          </p>
        ) : (
          <p className={s.callout}>
            {view === "signerVersionOutcome"
              ? "Matching signer count, version and outcome still groups different instructions together. The four-signer Burn shape has no earlier counterpart of its own."
              : "Requiring the same first Token-2022 instruction and position excludes the four-signer Burn shape because it had no earlier counterpart."}{" "}
            Matching describes the retained traffic mix. It does not identify a
            program change.
          </p>
        ))}
      {!sensitivity && (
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
      )}
    </section>
  );
}
