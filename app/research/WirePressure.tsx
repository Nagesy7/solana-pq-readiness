"use client";
import { useState } from "react";
import data from "../../public/wire-pressure.json";
import { ProviderByline } from "./ProviderCredits";
import TableScroll from "../TableScroll";
import s from "./Week.module.css";
import styles from "./Pressure.module.css";
const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (n: number, d: number) => ((100 * n) / d).toFixed(2) + "%";
const sol = (n: number) => (n / 1e9).toFixed(5);
const slotLowerBound = (bound: {
  bySlots: { slots: number; count: number }[];
  impossibleRetainingOne: number;
}) =>
  bound.bySlots
    .map(
      ({ slots, count }) =>
        count.toLocaleString("en-US") +
        " need " +
        slots +
        " slot" +
        (slots === 1 ? "" : "s"),
    )
    .join(" · ");
const { all, token, measured, tokenMeasured } = data.weekly;
const original = data.stream.baseline[0],
  full = data.stream.scenarios.at(-1)!;
const burnClose = token.families
  .filter((r) =>
    ["Burn + CloseAccount", "BurnChecked + CloseAccount"].includes(r.name),
  )
  .reduce((n, r) => n + r.count, 0);
function Density() {
  const [stress, setStress] = useState(false);
  const [cap, setCap] = useState(12288);
  const sample = stress ? data.constrained : data.stream;
  const base = sample.baseline.find((r) => r.cap === cap)!;
  const scenarios = sample.scenarios.filter((r) => r.cap === cap);
  const last = scenarios.at(-1)!;
  const rates = [base, ...scenarios].map((r) => [
    r.leaderLamports / r.packedBytes / (base.leaderLamports / base.packedBytes),
    r.leaderLamports / r.packedCu / (base.leaderLamports / base.packedCu),
  ]);
  const scale = Math.max(1.25, ...rates.flat());

  return (
    <div id="fee-density">
      <h3>What does a block earn per byte?</h3>
      <p className="sim-sub">
        We re-fetched Dec 26 fees for {fmt(data.stream.blocks)} slots sampled by
        Helius LaserStream. At full conversion and 12 KiB, the modeled leader
        fee per packed byte fell{" "}
        {pct(
          1 -
            full.leaderLamports /
              full.packedBytes /
              (original.leaderLamports / original.packedBytes),
          1,
        )}
        . Fees per execution CU changed by{" "}
        {pct(
          full.leaderLamports /
            full.packedCu /
            (original.leaderLamports / original.packedCu) -
            1,
          1,
        )}
        . The separate stress sample contains only weekly blocks that reached a
        budget.
      </p>
      <div className={s.line}>
        <div className={s.filters} role="group" aria-label="Fee sample">
          {["Stream slots", "Weekly stress cases"].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={stress === !!i}
              onClick={() => setStress(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className={s.filters}
          role="group"
          aria-label="Fee model wire limit"
        >
          {[8192, 12288].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={n === cap}
              onClick={() => setCap(n)}
            >
              {n / 1024} KiB
            </button>
          ))}
        </div>
      </div>
      <p className="sim-sub" aria-live="polite">
        {fmt(sample.rows)} non-votes across {fmt(sample.blocks)} blocks. At full
        conversion, {fmt(last.byteLimitedBlocks)} blocks excluded transactions
        for bytes and {fmt(last.cuLimitedBlocks)} for execution CU.
      </p>
      <div className={styles.chart} aria-hidden="true">
        {rates.map((pair, i) => (
          <div className={styles.track} key={i}>
            <span>{i ? scenarios[i - 1].adoption + "%" : "Original"}</span>
            <div style={{ backgroundSize: 100 / scale + "% 100%" }}>
              {pair.map((ratio, j) => (
                <i key={j} style={{ width: (100 * ratio) / scale + "%" }} />
              ))}
            </div>
          </div>
        ))}
        <div className={styles.legend}>
          <span>Per byte</span>
          <span>Per execution CU</span>
        </div>
      </div>
      <p className="replay-footnote">
        Each bar is relative to its original rate. The table shows ratios of
        totals in lamports. One billion lamports equals 1 SOL.
      </p>
      <TableScroll>
        <table className="replay-table" aria-label="Modeled leader fee density">
          <thead>
            <tr>
              <th scope="col">PQ share</th>
              {[
                "Packed",
                "Leader SOL",
                "Lamports / B",
                "Lamports / CU",
                "Wire drops",
                "Byte drops",
                "CU drops",
              ].map((k) => (
                <th key={k} className="num" scope="col">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[base, ...scenarios].map((r, i) => (
              <tr key={i}>
                <th scope="row">
                  {i ? scenarios[i - 1].adoption + "%" : "Original"}
                </th>
                {[
                  fmt(r.packed),
                  sol(r.leaderLamports),
                  (r.leaderLamports / r.packedBytes).toFixed(3),
                  (r.leaderLamports / r.packedCu).toFixed(3),
                  fmt(r.excluded.overCap),
                  fmt(r.excluded.byteLimited),
                  fmt(r.excluded.cuLimited),
                ].map((x, j) => (
                  <td key={j} className="num">
                    {x}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className="sim-sub">
        At full conversion, the per-transaction limit excluded{" "}
        {sol(last.excludedLamports.overCap)} SOL in modeled fees. The remaining
        block space excluded {sol(last.excludedLamports.byteLimited)} SOL and
        the compute budget excluded {sol(last.excludedLamports.cuLimited)} SOL.
      </p>
      <details className={s.details}>
        <summary>What the fee model holds constant</summary>
        <p className="sim-sub">
          We keep original order, execution CU and paid transaction fees. Under
          the <a href="https://solana.com/docs/core/fees">fee split</a>, we
          subtract 2,500 lamports per charged signature, including precompiles,
          to estimate leader fees. Separate tips are excluded. We sample
          adoption by first signature, then check wire size, 100M execution CU
          and 5 MiB including 56 bytes per packed transaction. This replay
          cannot predict bids, replacement demand, scheduling, extra
          verification costs or actual revenue.{" "}
          <a href="#post-quantum-fees">Explore fee ranking →</a>
        </p>
      </details>
    </div>
  );
}
export default function WirePressure() {
  const [onlyToken, setOnlyToken] = useState(true);
  const group = onlyToken ? token : all;
  const four = group.bySigners
    .filter((r) => r.signers >= 4)
    .reduce((n, r) => n + r.count, 0);
  const lowerBound = group.signatureSlotLowerBound;
  const canRetainOne = lowerBound.bySlots.reduce((n, r) => n + r.count, 0);
  return (
    <section
      id="wire-pressure"
      className={`replay-section bench-section ${s.root} ${styles.root}`}
      aria-labelledby="pressure-heading"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">
            Weekly overflows · December 19–25, 2026 UTC
          </div>
          <h2 id="pressure-heading">What still exceeds 12 KiB?</h2>
          <p className="sim-sub">
            {fmt(all.count)} of {fmt(measured)} non-votes exceeded the modeled
            limit ({pct(all.count, measured)}). Among transactions calling
            Token-2022 directly, {fmt(token.count)} of {fmt(tokenMeasured)}{" "}
            exceeded it ({pct(token.count, tokenMeasured)}). An overflow
            describes the whole transaction, including other programs.
          </p>
        </div>
        <a className="replay-repo-btn" href="/wire-pressure.json">
          Download evidence (JSON) ↗
        </a>
      </div>
      <ProviderByline dataset="/wire-pressure.json" />
      <p className="replay-footnote">
        <a href="#fee-density">Jump to fees per byte and compute unit ↓</a>
      </p>
      <div className={s.filters} role="group" aria-label="Overflow population">
        {["All overflows", "Token-2022"].map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={onlyToken === !!i}
            onClick={() => setOnlyToken(!!i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={s.panel} aria-live="polite">
        <strong>
          {fmt(four)} of {fmt(group.count)} had four or more signers
        </strong>
        <p className="sim-sub">
          Four ML-DSA-44 signer slots alone take 14,936 bytes. Three leave 1,086
          bytes for the message.
        </p>
        <div className={s.room}>
          {[
            ["Original successes", fmt(group.successful)],
            ["Median excess", fmt(group.excessBytes.p50) + " B"],
            ["95th percentile excess", fmt(group.excessBytes.p95) + " B"],
            ["Used lookups", fmt(group.lookup)],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className={s.panel}>
        <h3>Byte-only signature-slot lower bound</h3>
        <p className="sim-sub">
          Holding each message fixed, {fmt(canRetainOne)} transactions would
          need the shown number of 3,734-byte signature slots removed to fit
          within 12 KiB while retaining at least one signer.
        </p>
        <div className={s.room}>
          {lowerBound.bySlots.map(({ slots, count }) => (
            <div key={slots}>
              <span>Minimum slots</span>
              <strong>
                {fmt(count)} × {slots}
              </strong>
            </div>
          ))}
          <div>
            <span>Cannot retain one signer</span>
            <strong>{fmt(lowerBound.impossibleRetainingOne)}</strong>
          </div>
        </div>
        <p className="replay-footnote">
          This is a byte lower bound, not a finding that any signer is
          removable. It excludes message changes, authority, CPI, rent, compute
          and execution feasibility.
        </p>
      </div>
      <details className={s.details}>
        <summary>Inspect exact signer counts and account creation</summary>
        <TableScroll>
          <table className="replay-table" aria-label="Overflow signer counts">
            <thead>
              <tr>
                <th scope="col">Signers</th>
                {[
                  "Over 12 KiB",
                  "Succeeded",
                  "Creation candidates",
                  "Within size model",
                ].map((label) => (
                  <th key={label} scope="col" className="num">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group.bySigners.map((r) => (
                <tr key={r.signers}>
                  <th scope="row">{r.signers}</th>
                  {[
                    r.count,
                    r.successful,
                    r.creationCandidate,
                    r.candidateWithinLimit,
                  ].map((n, i) => (
                    <td key={i} className="num">
                      {fmt(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </details>
      <h3>Could a program-derived address help?</h3>
      <p className="sim-sub">
        Of {fmt(group.count)} overflows, {fmt(group.creationCandidate)}{" "}
        successful transactions directly created a funded account with a
        nonpayer signer. Removing only those signature slots while holding the
        message fixed brings {fmt(group.candidateWithinLimit)} within 12 KiB. Of
        those, {fmt(group.createdMintWithinLimit)} also initialized a Token-2022
        mint at a matching address.
      </p>
      <p className="replay-footnote">
        We require a System Program CreateAccount destination with zero balance
        before and a positive balance afterward. We exclude inner calls. A{" "}
        <a href="https://solana.com/docs/core/pda">PDA</a> needs a program to
        sign. Check ownership, authority, address changes and added instructions
        before redesigning. We found no qualifying direct creation in{" "}
        {fmt(group.noCandidate)} cases. Of these, {fmt(group.balanceOnly)}{" "}
        succeeded and showed a newly funded signer. A balance change alone
        cannot establish account creation.
      </p>
      <h3>Which Token-2022 instructions repeat?</h3>
      <p className="sim-sub">
        Burn-and-close sequences accounted for {fmt(burnClose)} of{" "}
        {fmt(token.count)} Token-2022 overflows ({pct(burnClose, token.count)}).
        Direct mint initialization appeared in {fmt(token.withInitializeMint)}.
        We group the ordered direct Token-2022 instructions, ignoring other
        programs. Each sequence can repeat. The instructions show what was
        requested, including on transactions that failed.
      </p>
      <TableScroll>
        <table className="replay-table" aria-label="Direct Token-2022 patterns">
          <thead>
            <tr>
              <th scope="col">Sequence</th>
              <th scope="col" className="num">
                Transactions
              </th>
              <th scope="col" className="num">
                Four or more signers
              </th>
              <th scope="col" className="num">
                Succeeded
              </th>
              <th scope="col">Byte lower bound</th>
            </tr>
          </thead>
          <tbody>
            {token.families.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                {[r.count, r.fourPlus, r.successful].map((n, i) => (
                  <td key={i} className="num">
                    {fmt(n)}
                  </td>
                ))}
                <td>
                  {slotLowerBound(r.signatureSlotLowerBound)}
                  {r.signatureSlotLowerBound.impossibleRetainingOne
                    ? " · " +
                      fmt(r.signatureSlotLowerBound.impossibleRetainingOne) +
                      " cannot retain one"
                    : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className="replay-footnote">
        For repeated operations, test smaller independent batches. Keep each
        burn or transfer with its dependent close. Preserve required approvals
        and check whether splitting would break atomicity.
      </p>
      <Density />
    </section>
  );
}
