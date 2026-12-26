"use client";
import { useState } from "react";
import TableScroll from "../TableScroll";
import { ProviderByline } from "./ProviderCredits";
import s from "./Week.module.css";
type Row = {
  name: string;
  measured: number;
  over8192: number;
  over12288: number;
};
type Sample = {
  label: string;
  first: string;
  last: string;
  dataset: string;
  rows: Row[];
};
const fmt = (n: number) => n.toLocaleString("en-US");
export default function ProgramRanking({ samples }: { samples: Sample[] }) {
  const [which, setWhich] = useState(0);
  const [cap, setCap] = useState<"over8192" | "over12288">("over8192");
  const sample = samples[which];
  const ranked = [...sample.rows].sort(
    (a, b) =>
      b[cap] - a[cap] ||
      b.measured - a.measured ||
      a.name.localeCompare(b.name),
  );
  return (
    <section
      className={s.root}
      id="program-overflow"
      aria-labelledby="program-title"
    >
      <h2 id="program-title">
        Which programs have the most oversized transactions?
      </h2>
      <div className={s.line}>
        <div role="group" aria-label="Program sample" className={s.filters}>
          {samples.map((item, i) => (
            <button
              type="button"
              key={item.label}
              aria-pressed={i === which}
              onClick={() => setWhich(i)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label="Rank by overflow count"
          className={s.filters}
        >
          <span>Rank by</span>
          <button
            type="button"
            aria-pressed={cap === "over8192"}
            onClick={() => setCap("over8192")}
          >
            Over 8 KiB
          </button>
          <button
            type="button"
            aria-pressed={cap === "over12288"}
            onClick={() => setCap("over12288")}
          >
            Over 12 KiB
          </button>
        </div>
      </div>
      <ProviderByline dataset={sample.dataset} />
      <p className="sim-sub" aria-live="polite">
        {sample.first} to {sample.last} UTC · {ranked.length} observed programs
        ranked by count over {cap === "over8192" ? 8 : 12} KiB. Each transaction
        counts once per program it calls directly. Rows can overlap. Small
        samples can give unstable percentages.
      </p>
      <TableScroll>
        <table
          className="replay-table"
          aria-label="Modeled transaction size by top-level program"
        >
          <thead>
            <tr>
              <th scope="col">Program</th>
              {[
                "Modeled",
                "Over 8 KiB",
                "Newly fit at 12 KiB",
                "Over 12 KiB",
                "Share over " + (cap === "over8192" ? 8 : 12) + " KiB",
              ].map((label, i) => (
                <th
                  key={label}
                  className="num"
                  scope="col"
                  aria-sort={
                    i === (cap === "over8192" ? 1 : 3)
                      ? "descending"
                      : undefined
                  }
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranked.map((p) => (
              <tr key={p.name}>
                <th scope="row">{p.name}</th>
                {[
                  p.measured,
                  p.over8192,
                  p.over8192 - p.over12288,
                  p.over12288,
                ].map((n, i) => (
                  <td key={i} className="num">
                    {fmt(n)}
                  </td>
                ))}
                <td className="num">
                  {!p.measured
                    ? "—"
                    : p[cap] && p[cap] / p.measured < 0.0001
                      ? "<0.01%"
                      : ((100 * p[cap]) / p.measured).toFixed(2) + "%"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className="replay-footnote">
        <a href={sample.dataset}>Download selected data ↗</a> · Modeled size
        includes all signers, even on failed transactions. Overflow does not
        establish a program failure.
      </p>
    </section>
  );
}
