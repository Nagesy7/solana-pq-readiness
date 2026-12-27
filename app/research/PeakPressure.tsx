"use client";

import { useId, useState } from "react";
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

export default function PeakPressure() {
  const id = useId();
  const [index, select] = useState(peak);
  const [adoption, setAdoption] = useState<(typeof keys)[number]>("100");
  const [metric, setMetric] = useState<"byteLimited12" | "packedDelta">(
    "byteLimited12",
  );
  const exclusions = metric === "byteLimited12";
  const selected = byAdoption[adoption];
  const values = selected[metric];
  const ceiling = exclusions ? 7000 : 55000;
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
            Explore {times.length} overlapping 15-minute windows. Each step
            moves the start by one minute. Counts include every observed block
            in the window.
          </p>
        </div>
        <a className="replay-repo-btn" href="/peak-byte-pressure.json">
          Window data (JSON) ↗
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
              aria-pressed={!exclusions}
              onClick={() => setMetric("packedDelta")}
            >
              Net packed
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
                  <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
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
            <div className={s.cursor} style={{ left: position(index) + "%" }}>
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
              {[0, 75, 150, 225].map((i) => (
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
          <button disabled={!high} onClick={() => select(values.indexOf(high))}>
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
      </div>
      <p className={s.note}>
        The model applies a 5 MiB block budget and a 100M execution CU ceiling.
        Exclusions use the 12 KiB cap. Net packed compares 12 KiB with 8 KiB.{" "}
        {adoption === "100" && (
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
