"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import {
  CAP_8K,
  CAP_12K,
  ML_DSA_44_SLOT,
} from "../../replay/laserstream/src/scenarios";
import type { concentration } from "../../lib/blockConcentration";
import TableScroll from "../TableScroll";
import s from "./Week.module.css";

type Counts = { measured: number; over8192: number; over12288: number };
type Population = Pick<
  typeof import("../../public/mainnet-week.json"),
  "packing" | "packingOutcomes"
> & {
  concentration: typeof concentration.all;
  blocks: number;
  groups: Record<string, Counts>;
  curve: number[];
};
type Study = Population & {
  highLoad: Population & { minCu: number };
  start: string;
  endExclusive: string;
  planned: number;
  nonVotes: number;
  unencodable: number;
  days: Array<Counts & { date: string; blocks: number }>;
};
const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (n: number, d: number) =>
  !d ? "—" : n && n / d < 0.0001 ? "<0.01%" : ((100 * n) / d).toFixed(2) + "%";
const filters = [
  ["signers", "All"],
  ["success", "Successful"],
  ["failed", "Failed"],
] as const;
const empty = { measured: 0, over8192: 0, over12288: 0 };

export default function Week({
  study,
  byline,
}: {
  study: Study;
  byline?: ReactNode;
}) {
  const [limit, setLimit] = useState(12288);
  const [scope, setScope] = useState("signers");
  const [busy, setBusy] = useState(false);
  const population = busy ? study.highLoad : study;
  const { all } = population.groups;
  const index = (limit - 8192) / 512;
  const over = population.curve[index];
  const baseline = population.curve[0];
  const filtered =
    population.groups[scope === "signers" ? "all" : scope] ?? empty;
  const rates = study.days
    .filter((d) => d.measured)
    .map((d) => (100 * d.over8192) / d.measured);

  return (
    <section
      id="mainnet-week"
      className={`replay-section bench-section ${s.root}`}
      aria-labelledby="week-heading"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">
            Seven-day sample · {study.start.slice(0, 10)} through{" "}
            {study.days.at(-1)?.date.slice(0, 10)} UTC
          </div>
          <h2 id="week-heading">How much room do signers need?</h2>
          <p className="sim-sub">
            We modeled {fmt(study.groups.all.measured)} non-vote transactions
            from {fmt(study.blocks)} finalized blocks. We allocated 3,734 bytes
            per ML-DSA-44 signer and inlined lookup addresses. Moving from 8 to
            12 KiB brings{" "}
            {fmt(study.groups.all.over8192 - study.groups.all.over12288)} more
            transactions under the wire limit.
          </p>
        </div>
        <a className="replay-repo-btn" href="/mainnet-week.json">
          View weekly sample (JSON) ↗
        </a>
      </div>

      <div className={s.filters} role="group" aria-label="Block sample">
        <button
          type="button"
          aria-pressed={!busy}
          onClick={() => setBusy(false)}
        >
          All blocks
        </button>
        <button type="button" aria-pressed={busy} onClick={() => setBusy(true)}>
          Highest CU · top 10%
        </button>
      </div>
      {byline}
      <p className="sim-sub" aria-live="polite">
        {fmt(population.blocks)} blocks · {fmt(all.measured)} transactions.
        {busy &&
          " Each block used at least " +
            fmt(study.highLoad.minCu) +
            " non-vote execution CU."}
      </p>
      <div className={s.panel}>
        <div className={s.line}>
          <label htmlFor="week-limit">Transaction size limit</label>
          <strong>
            {limit / 1024} KiB · {fmt(limit)} B
          </strong>
        </div>
        <div className={s.bars} aria-hidden="true">
          {population.curve.map((count, i) => (
            <i
              key={i}
              data-selected={i === index}
              style={{
                height: (baseline ? (count * 100) / baseline : 0) + "%",
              }}
            />
          ))}
        </div>
        <input
          id="week-limit"
          type="range"
          min={8192}
          max={16384}
          step={512}
          value={limit}
          aria-valuetext={limit / 1024 + " KiB"}
          aria-describedby="week-result"
          onChange={(event) => setLimit(event.currentTarget.valueAsNumber)}
        />
        <div className={s.axis} aria-hidden="true">
          <span>8 KiB</span>
          <span>12 KiB</span>
          <span>16 KiB</span>
        </div>
        <output id="week-result" htmlFor="week-limit">
          <strong>
            {fmt(over)} over the limit ({pct(over, all.measured)})
          </strong>{" "}
          {index === 0
            ? "· Baseline at 8 KiB."
            : "· " + fmt(baseline - over) + " more fit than at 8 KiB."}
        </output>
        <div
          className={s.room}
          role="group"
          aria-label="Message budget after signer slots"
        >
          {[1, 2, 3, 4].map((n) => {
            const available = limit - n * ML_DSA_44_SLOT;
            return (
              <div key={n}>
                <span>
                  {n} {n === 1 ? "signer" : "signers"}
                </span>
                <strong data-short={available < 0}>
                  {fmt(Math.abs(available))} B{" "}
                  {available < 0 ? "short" : "left"}
                </strong>
              </div>
            );
          })}
        </div>
      </div>
      <p className="replay-footnote">
        Each bar counts transactions that exceed its limit. Move the slider in
        512-byte steps. The remaining bytes must fit the entire message,
        including account keys and instructions.{" "}
        <a href="/transactions/#simulator">Try the size simulator →</a>
      </p>

      <BlockConcentration sample={population.concentration} />
      <LookupBudget population={population} busy={busy} />
      <Packing population={population} />
      <div className={s.line}>
        <h3>Signer outcomes at 8 and 12 KiB</h3>
        <div
          className={s.filters}
          role="group"
          aria-label="Original execution result"
        >
          {filters.map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={scope === id}
              onClick={() => setScope(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="sim-sub" aria-live="polite">
        Of {fmt(filtered.measured)} transactions in this group,{" "}
        {fmt(filtered.over12288)} still exceed 12 KiB.
      </p>
      <TableScroll>
        <table
          className="replay-table"
          aria-label="Modeled overflow by signer count"
        >
          <thead>
            <tr>
              <th scope="col">Signers</th>
              {[
                "Modeled",
                "Over 8 KiB",
                "Newly fit at 12 KiB",
                "Over 12 KiB",
                "Share over 12 KiB",
              ].map((label) => (
                <th key={label} scope="col" className="num">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {["1", "2", "3", "4+"].map((signers) => {
              const c = population.groups[scope + ":" + signers] ?? empty;
              return (
                <tr key={signers}>
                  <th scope="row">{signers}</th>
                  <td className="num">{fmt(c.measured)}</td>
                  <td className="num">{fmt(c.over8192)}</td>
                  <td className="num">{fmt(c.over8192 - c.over12288)}</td>
                  <td className="num">{fmt(c.over12288)}</td>
                  <td className="num">{pct(c.over12288, c.measured)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>

      <details className={s.details}>
        <summary>Compare signer strategies and lookup tables</summary>
        <p className="sim-sub">
          The first three rows change which signers use ML-DSA-44. The last two
          show every signer converted, split by whether the original transaction
          used address lookups. The samples differ in transaction mix.
        </p>
        <TableScroll>
          <table
            className="replay-table"
            aria-label="Signer strategies and lookup tables"
          >
            <thead>
              <tr>
                <th scope="col">Scenario</th>
                <th className="num" scope="col">
                  Modeled
                </th>
                <th scope="col" className="num">
                  Over 8 KiB
                </th>
                <th scope="col" className="num">
                  Over 12 KiB
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                ["model:payer", "Fee payer only"],
                ["model:wallets", "Exclude newly funded co-signers"],
                ["all", "Every signer"],
                ["lookup", "With lookups"],
                ["static", "Without lookups"],
              ].map(([key, name]) => {
                const c = population.groups[key] ?? empty;
                return (
                  <tr key={key}>
                    <th scope="row">{name}</th>
                    <td className="num">{fmt(c.measured)}</td>
                    <td className="num">
                      {fmt(c.over8192)} ({pct(c.over8192, c.measured)})
                    </td>
                    <td className="num">
                      {fmt(c.over12288)} ({pct(c.over12288, c.measured)})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className="replay-footnote">
          We treat a co-signer with a zero starting balance and a positive
          ending balance as newly funded. This heuristic does not identify its
          owner.
        </p>
      </details>
      <details className={s.details}>
        <summary>Daily samples · all blocks</summary>
        {rates.length > 0 && (
          <p className="sim-sub">
            The daily share above 8 KiB ranged from{" "}
            {Math.min(...rates).toFixed(2)}% to {Math.max(...rates).toFixed(2)}%
            across all execution results.
          </p>
        )}
        <TableScroll>
          <table
            className="replay-table"
            aria-label="Daily sample coverage and modeled overflow"
          >
            <thead>
              <tr>
                <th scope="col">Date (UTC)</th>
                {["Blocks", "Modeled", "Over 8 KiB", "Over 12 KiB"].map(
                  (label) => (
                    <th key={label} scope="col" className="num">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {study.days.map((d) => (
                <tr key={d.date}>
                  <th scope="row">{d.date.slice(0, 10)}</th>
                  <td className="num">{fmt(d.blocks)}</td>
                  <td className="num">{fmt(d.measured)}</td>
                  <td className="num">{pct(d.over8192, d.measured)}</td>
                  <td className="num">{pct(d.over12288, d.measured)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </details>
      <p className="replay-footnote">
        We divided each UTC day into {fmt(study.planned / 7)} equal slot
        intervals and targeted the midpoint of each. We retrieved{" "}
        {fmt(study.blocks)} of {fmt(study.planned)} targets. Of{" "}
        {fmt(study.nonVotes)} non-vote transactions, {fmt(study.unencodable)}{" "}
        could not be rebuilt as TxV2.{" "}
        <a href="/mainnet-week-slots.csv" download>
          Download the sampled slots (CSV) ↓
        </a>{" "}
        <a href="#helius-mainnet">Compare the separate stream sample ↓</a>
      </p>
    </section>
  );
}

function LookupBudget({
  population,
  busy,
}: {
  population: Population;
  busy: boolean;
}) {
  const [cap, setCap] = useState<number>(CAP_8K);
  const remaining = cap - 2 * ML_DSA_44_SLOT;
  const metric = cap === CAP_8K ? "over8192" : "over12288";
  return (
    <section
      id="lookup-budget"
      className={s.panel}
      aria-labelledby="lookup-heading"
    >
      <div className={s.line}>
        <h3 id="lookup-heading">Two signers and address lookup tables</h3>
        <div
          className={s.filters}
          role="group"
          aria-label="Two-signer wire limit"
        >
          {[CAP_8K, CAP_12K].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={cap === n}
              onClick={() => setCap(n)}
            >
              {n / 1024} KiB
            </button>
          ))}
        </div>
      </div>
      <p className="sim-sub">
        Two ML-DSA-44 signer slots use {fmt(2 * ML_DSA_44_SLOT)} bytes. The V2
        replay writes each address loaded from a lookup table (ALT) into the
        message at 32 bytes per address.
      </p>
      <div aria-live="polite">
        <p className="sim-sub">
          <strong>{fmt(remaining)} bytes left for the message.</strong> For
          example, 16 loaded addresses take 512 bytes, leaving{" "}
          {fmt(remaining - 512)} for static keys, instructions, headers and
          configuration.
        </p>
        <p className="replay-footnote">
          Over {cap / 1024} KiB · {busy ? "Highest CU · top 10%" : "All blocks"}{" "}
          · includes failed transactions
        </p>
        {(["lookup", "static"] as const).map((key) => {
          const row = population.groups[key + ":2"] ?? empty;
          return (
            <div key={key} className={s.comparison}>
              <div className={s.line}>
                <span>{key === "lookup" ? "Used lookups" : "No lookups"}</span>
                <strong>
                  {row.measured
                    ? fmt(row[metric]) +
                      " of " +
                      fmt(row.measured) +
                      " (" +
                      pct(row[metric], row.measured) +
                      ")"
                    : "No observations"}
                </strong>
              </div>
              <div aria-hidden="true">
                <div
                  style={{
                    width: row.measured
                      ? (100 * row[metric]) / row.measured + "%"
                      : "0%",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className="replay-footnote">
        The groups describe the original transactions. They contain different
        workloads, so the gap cannot measure the effect of adding a lookup table
        to the same transaction.{" "}
        <a href="/mainnet-week.json">Weekly data (JSON) ↗</a>
        {" · "}
        <a href="#byte-study">See the modeled byte breakdown ↓</a>
      </p>
    </section>
  );
}

function Packing({ population }: { population: Population }) {
  const [level, setLevel] = useState(3);
  const row = population.packing[level];
  const result = population.packingOutcomes[level];
  const signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);
  return (
    <section
      className={s.panel}
      id="weekly-packing"
      aria-labelledby="packing-title"
    >
      <div className={s.line}>
        <h3 id="packing-title">How many transactions fit per block?</h3>
        <div role="group" aria-label="Target PQ adoption" className={s.filters}>
          <span>PQ adoption</span>
          {population.packing.map(({ adoption }, i) => (
            <button
              type="button"
              key={adoption}
              aria-pressed={i === level}
              onClick={() => setLevel(i)}
            >
              {adoption}%
            </button>
          ))}
        </div>
      </div>
      <p className="sim-sub">
        Choose a target share of transactions to convert to ML-DSA-44. We
        compare fixed 8 and 12 KiB limits across all execution outcomes in the
        selected {fmt(population.blocks)} blocks.
      </p>
      <div className={s.room} aria-live="polite">
        {(
          [
            ["Newly within limit", fmt(row.over8192 - row.over12288)],
            ["Packed at 8 KiB", fmt(row.packed8)],
            ["Packed at 12 KiB", fmt(row.packed12)],
            ["Net change", signed(row.packed12 - row.packed8)],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className="sim-sub">
        At 12 KiB, {fmt(result.more)} blocks fit more transactions,{" "}
        {fmt(result.equal)} fit the same number and {fmt(result.fewer)} fit
        fewer. An early large transaction can displace several smaller ones
        later in the block.
      </p>
      {result.constrained.length > 0 && (
        <details className={s.details}>
          <summary>
            Inspect blocks that reached a budget ({result.constrained.length})
          </summary>
          <p className="sim-sub">
            At 8 KiB, the byte budget excluded {fmt(row.byteLimited8)}{" "}
            transactions and the compute budget excluded {fmt(row.cuLimited8)}.
            At 12 KiB, those counts were {fmt(row.byteLimited12)} and{" "}
            {fmt(row.cuLimited12)}, respectively.
          </p>
          <TableScroll>
            <table
              className="replay-table"
              aria-label="Budget-constrained blocks"
            >
              <thead>
                <tr>
                  <th scope="col">Mainnet slot</th>
                  {[
                    "Newly within limit",
                    "Packed at 8 KiB",
                    "Packed at 12 KiB",
                    "Net change",
                  ].map((label) => (
                    <th key={label} scope="col" className="num">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.constrained.map((b) => (
                  <tr key={b.slot}>
                    <th scope="row">
                      <a href={"https://explorer.solana.com/block/" + b.slot}>
                        {b.slot} ↗
                      </a>
                    </th>
                    <td className="num">{fmt(b.wireGain)}</td>
                    <td className="num">{fmt(b.packed8)}</td>
                    <td className="num">{fmt(b.packed12)}</td>
                    <td className="num">{signed(b.packed12 - b.packed8)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </details>
      )}
      <p className="replay-footnote">
        We replay non-votes in observed order, skipping transactions that exceed
        the wire limit or remaining block budget. Each block gets 5 MiB
        including 56 bytes per transaction for entry overhead, and 100M
        execution CU. This model excludes new verification costs and account
        contention. It cannot establish 200 ms execution or actual shred
        packing.
      </p>
    </section>
  );
}

function BlockConcentration({ sample }: { sample: typeof concentration.all }) {
  return (
    <div
      id="block-concentration"
      className={s.panel}
      role="group"
      aria-label="Overflow concentration"
    >
      <h3>How concentrated are wire overflows?</h3>
      <p className="sim-sub">
        For each limit, we ranked the {fmt(sample.blocks)} sampled blocks by the
        number of oversized transactions. The top 1% ({fmt(sample.topBlocks)}{" "}
        blocks, rounded up) can differ between limits. Lower slots win ties.
      </p>
      <div className={s.concentration}>
        {sample.limits.map((row) => (
          <div key={row.kib}>
            <b>{row.kib} KiB</b>
            <p>
              {fmt(row.affectedBlocks)} of {fmt(sample.blocks)} blocks had at
              least one overflow.
            </p>
            {(
              [
                ["Share of overflows", row.topOverflows, row.overflows],
                [
                  "Share of measured transactions",
                  row.topMeasured,
                  sample.measured,
                ],
              ] as const
            ).map(([label, count, total]) => (
              <div key={label} className={s.share}>
                <span>{label}</span>
                <b>{pct(count, total)}</b>
                <div aria-hidden="true">
                  <i
                    style={{
                      width: total ? (100 * count) / total + "%" : "0%",
                    }}
                  />
                </div>
                <small>
                  {fmt(count)} of {fmt(total)}
                </small>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="replay-footnote">
        Both shares use the same top blocks within each limit. Counts include
        failed executions. These are modeled wire sizes, not observed rejections
        or block packing losses.{" "}
        <a href="/block-concentration.json">Download counts (JSON) ↗</a>
      </p>
    </div>
  );
}
