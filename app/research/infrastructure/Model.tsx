"use client";
import { useState } from "react";
import followup from "../../../data/validator-followup.json";
import data from "../../../data/validator-demand.json";

const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const caps = ["eight", "twelve"] as const;
const label = { eight: "8 KiB", twelve: "12 KiB" };
const stamp = (time: string) => time.slice(11, 16);
export default function Model() {
  const [choice, choose] = useState(data.scenarios.length - 1);
  const [position, select] = useState(0);
  const [drive, setDrive] = useState("3.84");
  const [factor, setFactor] = useState("1");
  const [rate, setRate] = useState("5");
  const scenario = data.scenarios[choice];
  const { eight, twelve } = scenario;
  const series = data.intervals.map(({ start, blocks, scenarios }) => ({
    start,
    blocks,
    eight: scenarios[choice].eight / blocks / 1e6,
    twelve: scenarios[choice].twelve / blocks / 1e6,
  }));
  const point = series[position];
  const ceiling =
    Math.ceil(Math.max(...series.flatMap((p) => [p.eight, p.twelve])) * 10) /
    10;
  const valid =
    +drive >= 0.01 &&
    +drive <= 1000 &&
    +factor >= 0.01 &&
    +factor <= 100 &&
    +rate >= 0.01 &&
    +rate <= 5;
  return (
    <>
      <section id="demand">
        <div className="lab-row">
          <div>
            <small>Modeled · Finalized mainnet sample</small>
            <h2>Ledger demand</h2>
          </div>
          <div role="group" aria-label="PQ adoption" className="lab-toggle">
            <span>PQ adoption</span>
            {data.scenarios.map(({ adoption }, i) => (
              <button
                type="button"
                key={adoption}
                aria-pressed={i === choice}
                onClick={() => choose(i)}
              >
                {adoption}%
              </button>
            ))}
          </div>
        </div>
        <p>
          {fmt(data.blocks)} observed blocks · {fmt(data.transactions)} non-vote
          transactions · <a href="#method">{data.source}</a>
        </p>
        <div className="lab-panel">
          <div className="lab-grid" aria-live="polite">
            {caps.map((k) => (
              <div key={k}>
                <span className={k}>{label[k]} cap</span>
                <strong>{fmt(scenario[k].bytes / 1e9, 2)} GB</strong>
                {fmt(scenario[k].packed)} packed transactions
              </div>
            ))}
            <div>
              Change at 12 KiB
              <strong>{fmt((twelve.bytes / eight.bytes - 1) * 100, 2)}%</strong>
              {fmt((twelve.bytes - eight.bytes) / 1e9, 2)} GB difference
            </div>
          </div>
          <div className="lab-row">
            <h3>Mean MB per observed block</h3>
            <span>15-minute windows · UTC</span>
          </div>
          <div className="lab-chart">
            <div className="lab-scale" aria-hidden="true">
              <span>{fmt(ceiling, 1)}</span>
              <span>{fmt(ceiling / 2, 2)}</span>
              <span>0</span>
            </div>
            <div className="lab-plot" aria-hidden="true">
              {series.map((p, i) => (
                <div
                  key={p.start}
                  data-active={position === i}
                  onPointerEnter={() => select(i)}
                  onClick={() => select(i)}
                >
                  {caps.map((k) => (
                    <i
                      key={k}
                      className={k}
                      style={{ height: (100 * p[k]) / ceiling + "%" }}
                    />
                  ))}
                </div>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={series.length - 1}
              aria-label="15-minute window"
              aria-valuetext={
                point.start +
                " UTC, 8 KiB " +
                fmt(point.eight, 3) +
                " MB, 12 KiB " +
                fmt(point.twelve, 3) +
                " MB"
              }
              value={position}
              onChange={(e) => select(+e.target.value)}
            />
          </div>
          <div className="lab-row lab-readout">
            <span>
              {point.start.slice(5, 16).replace("T", " ")} UTC ·{" "}
              {fmt(point.blocks)} blocks
            </span>
            {caps.map((k) => (
              <span className={k} key={k}>
                {label[k]} · {fmt(point[k], 3)} MB
              </span>
            ))}
          </div>
          <table>
            <caption>Packed MB per observed block</caption>
            <thead>
              <tr>
                <th>Cap</th>
                <th>Mean</th>
                <th>p95</th>
                <th>p99</th>
                <th>Peak</th>
              </tr>
            </thead>
            <tbody>
              {caps.map((k) => (
                <tr key={k}>
                  <th scope="row">{label[k]}</th>
                  {[
                    scenario[k].bytes / data.blocks,
                    scenario[k].p95,
                    scenario[k].p99,
                    scenario[k].peak,
                  ].map((v, i) => (
                    <td key={i}>{fmt(v / 1e6, 2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <details>
            <summary>All {series.length} windows · MB per block</summary>
            <table>
              <thead>
                <tr>
                  <th>UTC start</th>
                  <th>Blocks</th>
                  <th>8 KiB</th>
                  <th>12 KiB</th>
                </tr>
              </thead>
              <tbody>
                {series.map((p) => (
                  <tr key={p.start}>
                    <th scope="row">{stamp(p.start)}</th>
                    <td>{fmt(p.blocks)}</td>
                    <td>{fmt(p.eight, 3)}</td>
                    <td>{fmt(p.twelve, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </div>
      </section>
      <section id="replication">
        <small>Modeled · {scenario.adoption}% PQ adoption</small>
        <h2>How did the next three hours compare?</h2>
        <p>
          We repeated the same packing rules on the next {fmt(followup.blocks)}{" "}
          observed blocks from {followup.start.slice(0, 10)},{" "}
          {stamp(followup.start)}–{stamp(followup.end)} UTC. The follow-up
          includes {fmt(followup.transactions)} non-vote transactions from{" "}
          {followup.source}.
        </p>
        <table>
          <caption>Mean packed MB per observed block</caption>
          <thead>
            <tr>
              <th>Sample</th>
              <th>8 KiB</th>
              <th>12 KiB</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {[data, followup].map((sample, i) => {
              const row = sample.scenarios.find(
                (s) => s.adoption === scenario.adoption,
              )!;
              return (
                <tr key={sample.start}>
                  <th scope="row">{i === 0 ? "First 8 h" : "Next 3 h"}</th>
                  {caps.map((k) => (
                    <td key={k}>
                      {fmt(row[k].bytes / sample.blocks / 1e6, 3)}
                    </td>
                  ))}
                  <td>
                    {fmt((row.twelve.bytes / row.eight.bytes - 1) * 100, 2)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p>
          Change compares the two caps within each sample. Workloads vary over
          time. Each 15-minute window contains at least 4,000 observed blocks
          and activity in every minute, which does not establish complete
          coverage. Drive projections below use the first eight hours.
        </p>
        <div className="lab-links">
          <a href="#demand">Change adoption ↑</a>
          <a href="/validator-followup.json">Follow-up JSON</a>
        </div>
      </section>
      <section id="budget">
        <small>Projection · {scenario.adoption}% PQ adoption</small>
        <h2>Drive budget</h2>
        <p>
          Repeat the mean packed block at a sustained rate. Set the ratio of
          host writes to packed bytes for your workload. The defaults assume one
          host write per byte and a full block every 200 ms (5 blocks/s). The
          sample averaged{" "}
          {fmt(
            (data.blocks * 1000) /
              (Date.parse(data.end) - Date.parse(data.start)),
            2,
          )}{" "}
          observed blocks/s.
        </p>
        <div className="lab-grid">
          {(
            [
              ["Drive capacity (TB)", drive, setDrive, 1000],
              ["Host writes / packed bytes", factor, setFactor, 100],
              ["Blocks per second", rate, setRate, 5],
            ] as const
          ).map(([name, value, set, max]) => (
            <label key={name}>
              {name}
              <input
                type="number"
                step="any"
                min={0.01}
                max={max}
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          ))}
        </div>
        {valid ? (
          <table aria-live="polite">
            <caption>Projected host writes</caption>
            <thead>
              <tr>
                <th>Cap</th>
                <th>MB/s</th>
                <th>TB/day</th>
                <th>DWPD</th>
              </tr>
            </thead>
            <tbody>
              {caps.map((k) => {
                const bytes =
                  (scenario[k].bytes / data.blocks) * +rate * +factor;
                const tb = (bytes * 86400) / 1e12;
                return (
                  <tr key={k}>
                    <th scope="row">{label[k]}</th>
                    <td>{fmt(bytes / 1e6, 3)}</td>
                    <td>{fmt(tb, 4)}</td>
                    <td>{fmt(tb / +drive, 4)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p role="alert">
            Enter at least 0.01 in each field, up to 1,000 TB, 100× writes and 5
            blocks/s.
          </p>
        )}
        <p>
          Drive writes per day (DWPD) divide daily host writes by usable
          capacity in decimal TB. This estimate excludes unrelated writes and
          cannot predict NAND wear or drive life.
        </p>
      </section>
    </>
  );
}
