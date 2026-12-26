import snapshot from "../../public/laserstream.json";
import { source } from "../../lib/site";
import Kpi from "../reports/Kpi";
import TableScroll from "../TableScroll";
import s from "./LaserStream.module.css";

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (n: number, total: number) => {
  if (!total) return "—";
  if (n && n / total < 0.0001) return "<0.01%";
  return ((100 * n) / total).toFixed(2) + "%";
};
const utc = (iso: string) => iso.slice(0, 19).replace("T", " ");
const { day, week } = snapshot.windows;

function SlotChart() {
  const slots = [...snapshot.slots].sort((a, b) => a.slot - b.slot);
  if (!slots.length) return null;
  const step = Math.ceil(slots.length / 96);
  const bins = [];
  for (let i = 0; i < slots.length; i += step) {
    const group = slots.slice(i, i + step);
    const total = group.reduce((sum, r) => sum + r.measured, 0);
    const over8 = group.reduce((sum, r) => sum + r.over8192, 0);
    const over12 = group.reduce((sum, r) => sum + r.over12288, 0);
    bins.push({ total, over8, over12, rate: total ? over8 / total : 0 });
  }
  const top = bins.reduce((a, b) => (a.rate >= b.rate ? a : b));
  const scale = top.rate || 1;
  return (
    <figure className={s.chart}>
      <figcaption>
        <strong>Share over 8 KiB by slot group</strong>
        <span className={s.keys}>
          <span>Fits at 12 KiB only</span>
          <span>Still over 12 KiB</span>
        </span>
      </figcaption>
      <div className={s.range}>
        <span>
          Peak · {pct(top.over8, top.total)} ({fmt(top.over8)} of{" "}
          {fmt(top.total)})
        </span>
        <span>
          {fmt(slots.length)} sampled slots · up to {step} per bar
        </span>
      </div>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${bins.length * 10} 100`}
        preserveAspectRatio="none"
      >
        {bins.map(({ total, over12, rate }, i) => {
          const h = (100 * rate) / scale;
          const tail = total ? (100 * over12) / total / scale : 0;
          return (
            <g key={i}>
              <rect
                x={i * 10}
                y={100 - h}
                width={8}
                height={h - tail}
                fill="var(--gold)"
              />
              <rect
                x={i * 10}
                y={100 - tail}
                width={8}
                height={tail}
                fill="var(--red)"
              />
            </g>
          );
        })}
      </svg>
      <div className={s.range}>
        <span>Slot {fmt(slots[0].slot)}</span>
        <span>Slot {fmt(slots[slots.length - 1].slot)}</span>
      </div>
    </figure>
  );
}

export default function LaserStream() {
  const { peak } = day;
  const programs = [...day.programs].sort(
    (a, b) => b.over8192 - a.over8192 || b.measured - a.measured,
  );
  return (
    <section
      className={`replay-section bench-section ${s.root}`}
      id="helius-mainnet"
      aria-labelledby="laserstream-heading"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">
            Finalized mainnet sample · through {utc(day.lastTime)} UTC
          </div>
          <h2 id="laserstream-heading">
            Which transactions would fit at 12 KiB?
          </h2>
          <p className="sim-sub">
            SolPQ rebuilt sampled non-vote transactions as TxV2 with 3,734 bytes
            per ML-DSA-44 signer. We measured the original transactions and
            modeled their new sizes. The results describe byte limits only.
          </p>
        </div>
        <a className="replay-repo-btn" href="/laserstream.json">
          View sample (JSON) ↗
        </a>
      </div>
      <div className={s.credit}>
        <a href="https://www.helius.dev/laserstream">
          Powered by Helius LaserStream
        </a>
        <span>Helius provided one complimentary month of Business access.</span>
      </div>
      <h3>
        24-hour window ·{" "}
        {fmt((Date.parse(day.lastTime) - Date.parse(day.firstTime)) / 1000)}{" "}
        seconds between first and last sample
      </h3>
      <div className={`replay-kpis ${s.results}`}>
        <Kpi label="Transactions modeled" value={fmt(day.measured)}>
          {fmt(day.blocks)} sampled blocks · {fmt(day.nonVotes - day.measured)}{" "}
          excluded from size estimates
        </Kpi>
        <Kpi label="Over 8 KiB" value={pct(day.over8192, day.measured)}>
          {fmt(day.over8192)} exceed 8,192 bytes
        </Kpi>
        <Kpi
          label="Newly fit at 12 KiB"
          value={fmt(day.over8192 - day.over12288)}
          tone="is-gold"
        >
          Between 8,193 and 12,288 bytes
        </Kpi>
        <Kpi label="Over 12 KiB" value={pct(day.over12288, day.measured)}>
          {fmt(day.over12288)} still exceed 12,288 bytes
        </Kpi>
      </div>
      <p className="replay-footnote">
        Of {fmt(day.nonVotes)} non-vote transactions, {fmt(day.multiSigner)} had
        multiple signers and {fmt(day.altTransactions)} used address lookup
        tables. The model inlined {fmt(day.altAddresses)} lookup addresses. The
        sample includes {fmt(day.failed)} failed transactions.
      </p>
      <SlotChart />
      <h3>Sample coverage</h3>
      <p className="sim-sub">
        Both windows end at the latest sampled block.{" "}
        {day.firstSlot === week.firstSlot && day.blocks === week.blocks
          ? "The same sample currently appears in both windows."
          : ""}{" "}
        The dates show the first and last observations in each window. The
        24-hour window spans {fmt(day.unsampledSlotNumbers)} unobserved slot
        numbers between samples, including possible skipped slots. SolPQ
        exported these results on {utc(snapshot.generatedAt)} UTC.
      </p>
      <TableScroll>
        <table
          className="replay-table"
          aria-label="LaserStream sample coverage and modeled overflow"
        >
          <thead>
            <tr>
              <th scope="col">Window</th>
              <th scope="col">First block · UTC</th>
              <th scope="col">Last block · UTC</th>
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
            {[day, week].map((w, i) => (
              <tr key={i}>
                <th scope="row">{i ? "7 days" : "24 hours"}</th>
                <td>{utc(w.firstTime)}</td>
                <td>{utc(w.lastTime)}</td>
                {[w.blocks, w.measured, w.over8192, w.over12288].map((n, j) => (
                  <td key={j} className="num">
                    {fmt(n)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <h3>Programs with the most transactions over 8 KiB</h3>
      <p className="sim-sub">
        Each transaction counts once per tracked program it calls directly. A
        transaction can appear in several rows. Counts cover the 24-hour sample.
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
                "Share over 8 KiB",
                "Newly fit at 12 KiB",
                "Over 12 KiB",
              ].map((label) => (
                <th scope="col" className="num" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {programs.map((p) => (
              <tr key={p.name}>
                <th scope="row">{p.name}</th>
                <td className="num">{fmt(p.measured)}</td>
                <td className="num">{fmt(p.over8192)}</td>
                <td className="num">{pct(p.over8192, p.measured)}</td>
                <td className="num">{fmt(p.over8192 - p.over12288)}</td>
                <td className="num">{fmt(p.over12288)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <h3>Peak compute in the 24-hour sample</h3>
      <p className="sim-sub">
        Slot {fmt(peak.slot)} had the highest recorded non-vote compute use at{" "}
        {fmt(peak.observedCu)} CU. The model tests a 100M CU budget and a 5 MiB
        limit in a 200 ms slot. It holds compute costs fixed as more
        transactions switch to ML-DSA-44. Each row targets a share of
        transactions. The actual count varies with the sample.
      </p>
      <TableScroll>
        <table
          className="replay-table"
          aria-label="Modeled peak slot packing by post-quantum adoption"
        >
          <thead>
            <tr>
              <th scope="col">PQ target</th>
              {[
                "Switched",
                "Over 8 KiB",
                "Over 12 KiB",
                "Packed at 8 KiB",
                "Packed at 12 KiB",
                "Original shreds",
                "Modeled shreds",
                "CU budget used at 12 KiB",
                "Byte budget used at 12 KiB",
              ].map((label) => (
                <th scope="col" className="num" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {peak.scenarios.map((row) => (
              <tr key={row.adoption}>
                <th scope="row">{row.adoption}%</th>
                {[
                  row.adopted,
                  row.over8192,
                  row.over12288,
                  row.packed8,
                  row.packed12,
                  row.originalShreds,
                  row.modeledShreds,
                ].map((n, j) => (
                  <td key={j} className="num">
                    {fmt(n)}
                  </td>
                ))}
                <td className="num">{pct(row.packedCu12, 100_000_000)}</td>
                <td className="num">{pct(row.packedBytes12, 5 * 2 ** 20)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className="replay-footnote">
        At full adoption across the 24-hour sample, the 12 KiB model skipped{" "}
        {fmt(day.scenarios[3].byteLimited12)} otherwise eligible transactions
        for block space and {fmt(day.scenarios[3].cuLimited12)} for compute. We
        use observed execution CU as a proxy and omit extra verification costs.
        This cannot establish 200 ms execution time. At full adoption,{" "}
        {fmt(peak.scenarios[3].unencodable)} peak-slot transactions could not be
        rebuilt and were excluded from both shred estimates. Shred estimates use
        the same transactions before applying size caps, with 56 bytes of entry
        overhead per transaction and 963 payload bytes per data shred. Actual
        entry boundaries and padding are unknown. Packing skips transactions
        without compute data. The 24-hour sample had {fmt(day.missingCu)} such
        transactions.
      </p>
      <div className={s.links}>
        <a href={source + "/blob/main/replay/laserstream/pilot-2026-12-26.md"}>
          Read the 1,000-block pilot report ↗
        </a>
        <a href={source + "/tree/main/replay/laserstream"}>
          Reproduce the benchmark ↗
        </a>
        <a href="#block-capacity">Compare block capacity ↓</a>
      </div>
    </section>
  );
}
