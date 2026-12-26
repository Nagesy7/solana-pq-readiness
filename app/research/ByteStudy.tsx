"use client";

import { useState } from "react";
import sample from "../../public/byte-study.json";
import { ProviderByline } from "./ProviderCredits";
import TableScroll from "../TableScroll";
import s from "./Week.module.css";

const format = (n: number) => n.toLocaleString("en-US");
const parts = [
  ["staticKeys", "Static account keys"],
  ["loadedKeys", "Loaded addresses"],
  ["instructionData", "Instruction data"],
  ["instructionIndexes", "Account indexes"],
  ["instructionHeaders", "Instruction headers"],
  ["framing", "Header, lifetime and config"],
] as const;

export default function ByteStudy() {
  const [scope, setScope] = useState<"all" | "lookup" | "static">("all");
  const group = sample[scope];
  const mean = (n: number) =>
    (n / group.count).toLocaleString("en-US", { maximumFractionDigits: 1 });
  return (
    <section
      id="byte-study"
      className={`replay-section bench-section ${s.root}`}
      aria-labelledby="bytes-heading"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">
            {sample.firstTime.slice(0, 10)} · {sample.firstTime.slice(11, 19)}{" "}
            to {sample.lastTime.slice(11, 19)} UTC
          </div>
          <h2 id="bytes-heading">Where do the bytes go with two signers?</h2>
          <p className="sim-sub">
            We matched {format(sample.blocks)} consecutive finalized LaserStream
            slots against Helius RPC. Of {format(sample.measured)} measured
            non-vote transactions, {format(sample.all.count)} had two signers.
            This short sample includes failed executions and is separate from
            the <a href="#lookup-budget">weekly comparison</a>.
          </p>
        </div>
        <a href="/byte-study.json" className="replay-repo-btn">
          Download bytes (JSON) ↗
        </a>
      </div>
      <ProviderByline dataset="/byte-study.json" />
      <div
        role="group"
        aria-label="Original address lookup use"
        className={`${s.filters} ${s.byteFilters}`}
      >
        {(["all", "lookup", "static"] as const).map((key, i) => (
          <button
            type="button"
            key={key}
            aria-pressed={scope === key}
            onClick={() => setScope(key)}
          >
            {["All", "Used lookups", "No lookups"][i]}
          </button>
        ))}
      </div>
      <div className={s.panel}>
        <div aria-live="polite">
          <strong>
            {format(group.over8192)} of {format(group.count)} exceed 8 KiB (
            {((100 * group.over8192) / group.count).toFixed(2)}%).{" "}
            {format(group.over12288)} exceed 12 KiB.
          </strong>
          <p className="sim-sub">
            The original wire averaged {mean(group.bytes.original.total)} B. The
            modeled wire averages {mean(group.bytes.wire.total)} B, including{" "}
            {mean(group.bytes.signerSlots.total)} B for two ML-DSA-44 signer
            slots (
            {(
              (100 * group.bytes.signerSlots.total) /
              group.bytes.wire.total
            ).toFixed(1)}
            % of modeled bytes).
          </p>
        </div>
        <h3 className={s.byteTitle}>
          Average message · {mean(group.bytes.message.total)} B
        </h3>
        {parts.map(([key, label]) => {
          const fraction = group.bytes[key].total / group.bytes.message.total;
          return (
            <div key={key} className={s.comparison}>
              <div className={s.line}>
                <span>{label}</span>
                <strong>
                  {mean(group.bytes[key].total)} B ·{" "}
                  {(100 * fraction).toFixed(1)}%
                </strong>
              </div>
              <div aria-hidden="true">
                <div style={{ width: 100 * fraction + "%" }} />
              </div>
            </div>
          );
        })}
        <p className="replay-footnote">
          Bars show shares of message bytes, excluding signer slots. The V2
          model writes loaded addresses inline at 32 bytes each. The two groups
          contain different transactions.
        </p>
      </div>
      <details className={s.details}>
        <summary>Median and 95th percentile sizes</summary>
        <TableScroll>
          <table
            className="replay-table"
            aria-label="Two-signer byte percentiles"
          >
            <thead>
              <tr>
                <th scope="col">Component</th>
                <th className="num" scope="col">
                  Median (B)
                </th>
                <th className="num" scope="col">
                  P95 (B)
                </th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ...parts,
                  ["message", "Modeled message"],
                  ["wire", "Modeled wire"],
                  ["original", "Original wire"],
                ] as const
              ).map(([k, label]) => (
                <tr key={k}>
                  <th scope="row">{label}</th>
                  <td className="num">{format(group.bytes[k].p50)}</td>
                  <td className="num">{format(group.bytes[k].p95)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className="replay-footnote">
          Each row uses nearest-rank percentiles. Different transactions can set
          each percentile, so the rows cannot be added.
        </p>
      </details>
    </section>
  );
}
