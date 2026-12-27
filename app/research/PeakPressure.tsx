"use client";

import { useId, useState } from "react";
import distribution from "../../replay/laserstream/fixtures/packing-distribution.json";
import data from "../../public/peak-byte-pressure.json";
import { ProviderByline } from "./ProviderCredits";
import s from "./PeakPressure.module.css";

const format = (n: number) => n.toLocaleString("en-US");
const keys = ["10", "25", "50", "100"] as const;
const { times, byAdoption, windowMinutes } = data;
const full = byAdoption["100"];
const max = Math.max(...full.byteLimited12);
const peak = full.byteLimited12.indexOf(max);
const clock = (index: number) =>
  new Date(Date.parse(data.start) + 60000 * index).toISOString().slice(11, 16);
const position = (i: number) => (i * 100) / (times.length - 1);
const signed = (n: number) => (n > 0 ? "+" : "") + format(n);

type Adoption = (typeof keys)[number];

function BlockLosses({ adoption }: { adoption: Adoption }) {
  const { intervals, totals } = distribution;
  const counts = intervals.map((row) => row.scenarios[adoption].negativeBlocks);
  const maxLoss = Math.max(...counts);
  const peakIndex = counts.indexOf(maxLoss);
  const [manualIndex, select] = useState<number | null>(null);
  const index = manualIndex ?? peakIndex;
  const row = intervals[index];
  const current = row.scenarios[adoption];
  const total = totals.scenarios[adoption];
  const range = row.start.slice(11, 16) + "–" + row.end.slice(11, 16) + " UTC";
  return (
    <>
      <div className={s.readout} aria-live="polite" aria-atomic="true">
        <div>
          <span>Blocks packing fewer transactions at 12 KiB</span>
          <strong>
            {current.negativeBlocks} <small>of {format(row.blocks)}</small>
          </strong>
        </div>
        <div>
          <b>{range}</b>
          <span>
            {format(current.positiveBlocks)} packed more ·{" "}
            {format(current.tiedBlocks)} tied
          </span>
        </div>
      </div>
      <div className={s.chart}>
        <div className={s.scale} aria-hidden="true">
          <span>{maxLoss || 1}</span>
          <span>0</span>
        </div>
        <div className={s.plot}>
          <div className={s.bars} aria-hidden="true">
            {counts.map((count, i) => (
              <div key={intervals[i].start} data-selected={i === index}>
                <i style={{ height: (count / (maxLoss || 1)) * 100 + "%" }} />
              </div>
            ))}
          </div>
          <input
            type="range"
            style={{
              insetInline: `calc(${50 / intervals.length}% - 9px)`,
              width: `calc(${100 - 100 / intervals.length}% + 18px)`,
            }}
            min={0}
            max={intervals.length - 1}
            value={index}
            aria-label="Non-overlapping interval"
            aria-valuetext={range}
            onChange={(e) => select(e.currentTarget.valueAsNumber)}
          />
          <div className={s.ticks}>
            <span>{totals.start.slice(11, 16)}</span>
            <span>{totals.end.slice(11, 16)} UTC</span>
          </div>
        </div>
      </div>
      <div className={s.actions}>
        <span>
          {maxLoss
            ? "Blocks per 15-minute interval"
            : "No blocks packed fewer transactions."}
        </span>
        <button disabled={!maxLoss} onClick={() => select(null)}>
          Jump to peak ↗
        </button>
      </div>
      <dl className={s.details}>
        <div>
          <dt>Transactions gained</dt>
          <dd>{format(current.grossGain)}</dd>
        </div>
        <div>
          <dt>Transactions lost</dt>
          <dd>{format(current.grossLoss)}</dd>
        </div>
        <div>
          <dt>Net packed</dt>
          <dd>{signed(current.packedDelta)}</dd>
        </div>
      </dl>
      <p className={s.note}>
        Across all {format(totals.blocks)} blocks at {adoption}% adoption,{" "}
        {format(total.negativeBlocks)} packed fewer transactions. The model
        packed {format(total.grossGain)} more transactions in blocks that gained
        capacity and {format(total.grossLoss)} fewer in blocks that lost
        capacity. The net change was {signed(total.packedDelta)}.
      </p>
    </>
  );
}

export default function PeakPressure() {
  const id = useId();
  const [index, select] = useState(peak);
  const [adoption, setAdoption] = useState<Adoption>("100");
  const [metric, setMetric] = useState<
    "byteLimited12" | "packedDelta" | "losses"
  >("byteLimited12");
  const exclusions = metric === "byteLimited12";
  const losses = metric === "losses";
  const selected = byAdoption[adoption];
  const values = selected[exclusions ? "byteLimited12" : "packedDelta"];
  const ceiling = Math.max(exclusions ? 7000 : 55000, Math.max(...values));
  const y = (v: number) => 100 - (v / ceiling) * 100;
  const line = (arr: number[]) =>
    arr.map((n, i) => position(i).toFixed(2) + "," + y(n).toFixed(2)).join(" ");
  const range = times[index] + "–" + clock(index + windowMinutes) + " UTC";
  const high = Math.max(...values);
  const label = exclusions
    ? "Byte exclusions at 12 KiB"
    : "Change packed at 12 vs 8 KiB";
  return (
    <section
      className={`replay-section bench-section ${s.root}`}
      id="peak-byte-pressure"
      aria-labelledby="pressure-windows-title"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">Helius LaserStream · Dec 26, 2026</div>
          <h2 id="pressure-windows-title">When does block space run short?</h2>
          <p className="sim-sub">
            {losses ? (
              `Compare ${distribution.intervals.length} non-overlapping 15-minute intervals. Each bar counts blocks where the model packed fewer transactions at 12 KiB than at 8 KiB.`
            ) : (
              <>
                Explore {times.length} overlapping 15-minute windows. Each step
                moves the start by one minute. Counts include every observed
                block in the window.
              </>
            )}
          </p>
        </div>
        <a
          className="replay-repo-btn"
          href={
            losses ? "/packing-distribution.json" : "/peak-byte-pressure.json"
          }
        >
          {losses ? "Block distribution" : "Window data"} (JSON) ↗
        </a>
      </div>
      <ProviderByline dataset="/peak-byte-pressure.json" />
      <div className={s.panel}>
        <div className={s.toolbar}>
          <div role="group" aria-label="Window metric" className={s.switch}>
            <button
              aria-pressed={exclusions}
              onClick={() => setMetric("byteLimited12")}
            >
              Byte exclusions
            </button>
            <button
              aria-pressed={metric === "packedDelta"}
              onClick={() => setMetric("packedDelta")}
            >
              Net packed
            </button>
            <button aria-pressed={losses} onClick={() => setMetric("losses")}>
              Block losses
            </button>
          </div>
          <div className={s.settings}>
            <span>PQ adoption</span>
            <div className={s.switch} role="group" aria-label="Window adoption">
              {keys.map((k) => (
                <button
                  key={k}
                  aria-pressed={k === adoption}
                  onClick={() => setAdoption(k)}
                >
                  {k}%
                </button>
              ))}
            </div>
          </div>
        </div>
        {losses ? (
          <BlockLosses adoption={adoption} />
        ) : (
          <>
            <div className={s.readout} aria-live="polite" aria-atomic="true">
              <div>
                <span>{label}</span>
                <strong>
                  {exclusions ? format(values[index]) : signed(values[index])}
                </strong>
              </div>
              <div>
                <b>{range}</b>
                <span>
                  {format(data.blocks[index])} blocks ·{" "}
                  {format(data.transactions[index])} transactions
                </span>
              </div>
            </div>
            <div className={s.chart}>
              <div className={s.scale} aria-hidden="true">
                {[ceiling, ceiling / 2, 0].map((n) => (
                  <span key={n}>{format(n)}</span>
                ))}
              </div>
              <div className={s.plot}>
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={id} x2="0" y2="1">
                      <stop stopColor="currentColor" stopOpacity=".4" />
                      <stop
                        offset="1"
                        stopColor="currentColor"
                        stopOpacity=".02"
                      />
                    </linearGradient>
                  </defs>
                  {[0, 25, 50, 75, 100].map((n) => (
                    <line
                      key={n}
                      x1={0}
                      x2={100}
                      y1={n}
                      y2={n}
                      stroke="var(--line)"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  <polygon
                    points={`0,100 ${line(values)} 100,100`}
                    fill={`url(#${id})`}
                  />
                  <polyline
                    points={line(values)}
                    stroke="currentColor"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                  />
                  {exclusions && adoption === "100" && (
                    <line
                      x1="0"
                      x2="100"
                      y1={y(data.percentile.threshold)}
                      y2={y(data.percentile.threshold)}
                      stroke="var(--violet)"
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>
                <div
                  className={s.cursor}
                  style={{ left: position(index) + "%" }}
                >
                  <i style={{ top: y(values[index]) + "%" }} />
                </div>
                <input
                  aria-label="Window start"
                  aria-valuetext={range}
                  type="range"
                  min={0}
                  max={times.length - 1}
                  value={index}
                  onChange={(e) => select(e.currentTarget.valueAsNumber)}
                />
                <div className={s.ticks}>
                  {[0, 1, 2, 3]
                    .map((step) => Math.round((step * (times.length - 1)) / 3))
                    .map((i) => (
                      <span key={i}>{times[i]}</span>
                    ))}
                </div>
              </div>
            </div>
            <div className={s.actions}>
              <span>
                {high === 0 ? (
                  "No byte exclusions at this adoption level."
                ) : exclusions && adoption === "100" ? (
                  <>
                    <i />
                    95th percentile · {format(data.percentile.threshold)}
                  </>
                ) : (
                  "Window start · UTC"
                )}
              </span>
              <button
                disabled={!high}
                onClick={() => select(values.indexOf(high))}
              >
                Jump to peak ↗
              </button>
            </div>
            <dl className={s.details}>
              <div>
                <dt>Byte exclusions</dt>
                <dd>{format(selected.byteLimited12[index])}</dd>
              </div>
              <div>
                <dt>CU exclusions</dt>
                <dd>{format(selected.cuLimited12[index])}</dd>
              </div>
              <div>
                <dt>Net packed</dt>
                <dd>{signed(selected.packedDelta[index])}</dd>
              </div>
            </dl>
          </>
        )}
      </div>
      <p className={s.note}>
        {losses &&
          "Select a bar to keep that interval while comparing adoption levels. "}
        The model applies a 5 MiB block budget and a 100M execution CU ceiling.
        Exclusions use the 12 KiB cap. Net packed compares 12 KiB with 8 KiB.{" "}
        {!losses && adoption === "100" && (
          <>
            Byte exclusions occurred in {data.minutesWithPressureAt100[index]}{" "}
            of 15 minutes.{" "}
          </>
        )}
        The <a href="#fee-stress">fee replay</a> selects only constrained
        blocks, so its result can differ.
      </p>
    </section>
  );
}
