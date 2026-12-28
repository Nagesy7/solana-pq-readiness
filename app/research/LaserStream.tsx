import peaks from "../../data/token-peaks.json";
import controls from "../../data/token-controls.json";
import distribution from "../../data/token-slot-distribution.json";
import TokenHoldout from "./TokenHoldout";
import ProgramRanking from "./ProgramRanking";
import study from "../../public/mainnet-week.json";
import coverage from "../../public/stream-coverage.json";
import snapshot from "../../public/laserstream.json";
import { source } from "../../lib/site";
import TokenRecurrence from "./TokenRecurrence";
import Kpi from "../reports/Kpi";
import TableScroll from "../TableScroll";
import { ProviderByline } from "./Providers";
import s from "./LaserStream.module.css";

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (n: number, total: number) => {
  if (!total) return "—";
  if (n && n / total < 0.0001) return "<0.01%";
  return ((100 * n) / total).toFixed(2) + "%";
};
const pctOffset = (offset: number, span: number) => (100 * offset) / span + "%";
const utc = (iso: string) => iso.slice(0, 19).replace("T", " ");
const { day, week } = snapshot.windows;
const sameWindow =
  day.firstSlot === week.firstSlot &&
  day.lastSlot === week.lastSlot &&
  day.blocks === week.blocks;
// The finalized slot comparison belongs only to this frozen export.
const checkedDay =
  snapshot.generatedAt === "2026-12-27T19:56:18.972Z" &&
  day.firstSlot === 486321264 &&
  day.lastSlot === 486721088 &&
  day.blocks === 399279;
const windowLabel = (index: number) => {
  const partial = index
    ? week.observedMinutes < 10080
    : day.observedMinutes < 1440;
  return (index ? "7 days" : "24 hours") + (partial ? " · partial" : "");
};

function TokenConcentration() {
  const { blocks, tokenOver12288, over12288, blocksByOverflowCount } =
    distribution;
  const twelve = peaks.signerCounts.find((r) => r.signers === 12)!;
  const capacity = peaks.mixed.capacity.filter((r) => r.signers === 12);
  const signatureBound = peaks.signerCounts
    .filter((r) => r.signers * peaks.signerBytes > peaks.wireLimit)
    .reduce((sum, r) => sum + r.count, 0);
  const ranked = [...blocksByOverflowCount].reverse();
  const affected = blocks - (ranked.find(([count]) => count === 0)?.[1] ?? 0);
  return (
    <figure id="token-slot-distribution" className={s.chart}>
      <figcaption>
        <strong>Token-2022 · Where do 12 KiB overflows cluster?</strong>
        <a href="/token-slot-distribution.json">Distribution JSON ↗</a>
      </figcaption>
      <div className={s.credit}>
        <ProviderByline dataset="/laserstream.json" />
      </div>
      <p>
        Of {fmt(over12288)} modeled transactions above 12 KiB,{" "}
        {fmt(tokenOver12288)} included a direct Token-2022 instruction (
        {pct(tokenOver12288, over12288)}). They appeared in {fmt(affected)} of{" "}
        {fmt(blocks)} sampled blocks.
      </p>
      <p>
        Rank blocks by the number of these transactions. Each bar shows the
        cumulative share of the {fmt(tokenOver12288)} transactions.
      </p>
      {[1, 5, 10].map((percent) => {
        const size = Math.ceil((blocks * percent) / 100);
        let remaining = size,
          total = 0;
        for (const [count, frequency] of ranked) {
          const used = Math.min(remaining, frequency);
          total += count * used;
          remaining -= used;
          if (!remaining) break;
        }
        const share = pct(total, tokenOver12288);
        return (
          <div key={percent}>
            <div className={s.range}>
              <span>
                Top {percent}% · {fmt(size)} blocks
              </span>
              <strong>
                {fmt(total)} · {share}
              </strong>
            </div>
            <div className={s.track} aria-hidden="true">
              <i style={{ left: 0, width: share }} />
            </div>
          </div>
        );
      })}
      <p>
        Fixed sample from slots {fmt(distribution.firstSlot)} to{" "}
        {fmt(distribution.lastSlot)}. A transaction can call several programs.
        The counts cannot identify which instruction pushed it over the limit.
      </p>
      <details className={s.peakDetails}>
        <summary>
          Why signer count matters in the top {peaks.slots.length} blocks
        </summary>
        <p>
          We replayed the {peaks.slots.length} blocks with the most Token-2022
          overflows using finalized Solana public RPC data. These blocks
          represent an extreme case.
        </p>
        <div className={s.range}>
          <span>12 signers</span>
          <strong>
            {fmt(twelve.count)} of {fmt(peaks.over12288)} ·{" "}
            {pct(twelve.count, peaks.over12288)}
          </strong>
        </div>
        <div className={s.track} aria-hidden="true">
          <i style={{ left: 0, width: pct(twelve.count, peaks.over12288) }} />
        </div>
        <p>
          At {fmt(peaks.signerBytes)} bytes per ML-DSA-44 signer, signature
          slots alone exceed 12 KiB for {fmt(signatureBound)} of these{" "}
          {fmt(peaks.over12288)} transactions. Shortening the message alone
          would leave them over the limit.
        </p>
        <p>
          Among the 12-signer transactions, {fmt(twelve.successful)} originally
          succeeded and {fmt(twelve.count - twelve.successful)} failed. Those
          outcomes predate the size simulation.
        </p>
        <p>
          Keeping all 12 signers and the same message, the 12 KiB limit leaves
          room for at most {Math.max(...capacity.map((r) => r.maxPQ))} ML-DSA-44
          signers in this sample. Each remaining Ed25519 signer takes 65 bytes.
        </p>
        <p>
          Across all {fmt(peaks.over12288)} overflows, keeping Ed25519 only for
          non-payers whose balance rose from zero lets{" "}
          {fmt(peaks.mixed.newlyFundedFit)} fit. Extending that exception to all
          non-payers with zero starting SOL lets{" "}
          {fmt(peaks.mixed.zeroPreBalanceFit)} fit, leaving{" "}
          {fmt(peaks.over12288 - peaks.mixed.zeroPreBalanceFit)} over the limit.
          Balances alone cannot identify temporary keys or show which signers
          can safely change.
        </p>
        <a href="/token-peaks.json">Peak block data ↗</a>
      </details>
    </figure>
  );
}

function TokenControls() {
  const { peaks, controls: matches } = controls.aggregate;
  return (
    <figure id="token-controls" className={s.chart}>
      <figcaption>
        <strong>Token-2022 · Blocks with similar workloads</strong>
        <a href="/token-controls.json">Matched blocks JSON ↗</a>
      </figcaption>
      <div className={s.credit}>
        <ProviderByline dataset="/laserstream.json" />
      </div>
      <p>
        The {peaks.blocks} peak blocks contained {fmt(peaks.nonVotes)} non-vote
        transactions. The {matches.blocks} comparison blocks contained{" "}
        {fmt(matches.nonVotes)}. The share of direct Token-2022 transactions
        above the modeled 12 KiB limit differed sharply.
      </p>
      {[peaks, matches].map(({ token2022: { over12288, measured } }, index) => {
        const share = pct(over12288, measured);
        return (
          <div key={index}>
            <div className={s.range}>
              <span>{index ? "Matched blocks" : "Peak blocks"}</span>
              <strong>
                {fmt(over12288)} of {fmt(measured)} · {share}
              </strong>
            </div>
            <div className={s.track} aria-hidden="true">
              <i style={{ left: 0, width: share }} />
            </div>
          </div>
        );
      })}
      <p>
        We picked peaks by overflow count. This comparison describes those
        extremes. It cannot explain the cause or estimate mainnet prevalence.
      </p>
      <details className={s.peakDetails}>
        <summary>How we matched the blocks</summary>
        <p>
          For each peak, starting with the highest count, we chose the closest
          unused block from {fmt(controls.population.blocks - peaks.blocks)}{" "}
          eligible blocks after excluding the peaks. We matched on non-vote
          transaction count, observed compute units and slot proximity. Program
          mix and signer counts could differ.
        </p>
        <p>
          The largest gaps within a pair were{" "}
          {fmt(
            Math.max(
              ...controls.pairs.map(({ peak, control }) =>
                Math.abs(peak.nonVotes - control.nonVotes),
              ),
            ),
          )}{" "}
          transactions,{" "}
          {fmt(
            Math.max(
              ...controls.pairs.map(({ peak, control }) =>
                Math.abs(peak.observedCu - control.observedCu),
              ),
            ),
          )}{" "}
          compute units and{" "}
          {fmt(
            Math.max(
              ...controls.pairs.map(({ peak, control }) =>
                Math.abs(peak.slot - control.slot),
              ),
            ),
          )}{" "}
          slots.
        </p>
      </details>
    </figure>
  );
}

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
          Latest {fmt(slots.length)} sampled slots · up to {step} per bar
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
  const programs = Object.entries(study.groups)
    .filter(([key]) => key.startsWith("program:"))
    .map(([key, counts]) => ({ name: key.slice(8), ...counts }));
  type Replay = {
    program: string;
    blocks: number;
    signers: Record<
      string,
      {
        measured: number;
        successful: number;
        over8192: number;
        over12288: number;
      }
    >;
  };
  const replay = (study as typeof study & { programReplay?: Replay })
    .programReplay;
  return (
    <>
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
              SolPQ rebuilt sampled non-vote transactions as TxV2 with 3,734
              bytes per ML-DSA-44 signer. We measured the original transactions
              and modeled their new sizes. The results describe byte limits
              only.
            </p>
          </div>
          <a className="replay-repo-btn" href="/laserstream.json">
            View sample (JSON) ↗
          </a>
        </div>
        <div className={s.credit}>
          <ProviderByline dataset="/laserstream.json" />
        </div>
        <h3>
          {day.observedMinutes < 1440
            ? "Partial 24-hour sample"
            : "24-hour sample"}{" "}
          · {fmt(day.observedMinutes)} of 1,440 minutes observed
        </h3>
        <div className={`replay-kpis ${s.results}`}>
          <Kpi label="Transactions modeled" value={fmt(day.measured)}>
            {fmt(day.blocks)} sampled blocks ·{" "}
            {fmt(day.nonVotes - day.measured)} excluded from size estimates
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
          Of {fmt(day.nonVotes)} non-vote transactions, {fmt(day.multiSigner)}{" "}
          had multiple signers and {fmt(day.altTransactions)} used address
          lookup tables. The model inlined {fmt(day.altAddresses)} lookup
          addresses. The sample includes {fmt(day.failed)} failed transactions.
        </p>
        <SlotChart />
        <h3>Sample coverage</h3>
        <p className="sim-sub">
          Both windows end at the latest sampled block.{" "}
          {sameWindow
            ? "The same sample currently appears in both windows."
            : ""}{" "}
          A minute counts if at least one block was observed in that 60-second
          interval, counting backward from the window end. Even a minute with
          observations can have missing blocks. SolPQ exported these results on{" "}
          {utc(snapshot.generatedAt)} UTC.
        </p>
        {checkedDay ? (
          <p>
            The 24-hour sample matched all {fmt(day.blocks)} slots returned by
            Helius finalized <code>getBlocks</code> from {fmt(day.firstSlot)} to{" "}
            {fmt(day.lastSlot)}, with no extra slots. Neither source included
            the other {fmt(day.unsampledSlotNumbers)} slot numbers. This checks
            slot coverage with the same provider. It does not verify block
            contents.
          </p>
        ) : (
          <p>
            The day sample spans {fmt(day.lastSlot - day.firstSlot + 1)} slot
            numbers, including {fmt(day.unsampledSlotNumbers)} unobserved slots.
            Some may have been skipped.
          </p>
        )}
        <figure id="stream-coverage" className={s.chart}>
          <figcaption className={s.keys}>
            <strong>
              Earlier pilot · Finalized RPC coverage ·{" "}
              {pct(
                coverage.sampled - coverage.sampledNotReturned,
                coverage.returned,
              )}
            </strong>
            <a href="/stream-coverage.json">Download slot ranges (JSON) ↗</a>
          </figcaption>
          <div className={s.credit}>
            <ProviderByline dataset="/stream-coverage.json" />
          </div>
          <div className={s.track} aria-hidden="true">
            {coverage.sampledRanges.map(([start, end]) => {
              const width = coverage.lastSlot - coverage.firstSlot + 1;
              return (
                <i
                  key={start}
                  style={{
                    left: pctOffset(start - coverage.firstSlot, width),
                    width: pctOffset(end - start + 1, width),
                  }}
                />
              );
            })}
          </div>
          <div className={s.range}>
            <span>Slot {fmt(coverage.firstSlot)}</span>
            <span>{fmt(coverage.lastSlot)}</span>
          </div>
          <p>
            In this fixed range, LaserStream captured{" "}
            {fmt(coverage.sampled - coverage.sampledNotReturned)} of{" "}
            {fmt(coverage.returned)} blocks returned by Helius RPC.{" "}
            {fmt(coverage.returnedNotSampled)} appeared only in RPC and{" "}
            {fmt(coverage.sampledNotReturned)} only in the stream. RPC omitted{" "}
            {fmt(coverage.notReturned)} slot numbers. The reason is unknown.
          </p>
          <p className="replay-footnote">
            Mint marks sampled slots. The longest stretch covered{" "}
            {fmt(coverage.longestRun.blocks)} successive RPC results. Four block
            summaries matched finalized RPC, including the peak compute block in
            that fixed range. Both feeds come from Helius. Checked{" "}
            {utc(coverage.checkedAt)} UTC.
          </p>
        </figure>
        <TableScroll>
          <table
            className="replay-table"
            aria-label="LaserStream sample coverage and modeled overflow"
          >
            <thead>
              <tr>
                <th scope="col">Window</th>
                <th scope="col">Minutes observed</th>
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
                  <th scope="row">{windowLabel(i)}</th>
                  <td>
                    {fmt(w.observedMinutes)} / {fmt(i ? 10080 : 1440)}
                  </td>
                  <td>{utc(w.firstTime)}</td>
                  <td>{utc(w.lastTime)}</td>
                  {[w.blocks, w.measured, w.over8192, w.over12288].map(
                    (n, j) => (
                      <td key={j} className="num">
                        {fmt(n)}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <a href="#program-overflow">
          Compare program overflow and signer counts ↓
        </a>
        <h3>Peak compute in the current sample</h3>
        <p className="sim-sub">
          Slot {fmt(peak.slot)} had the highest recorded non-vote compute use at{" "}
          {fmt(peak.observedCu)} CU. The model tests a 100M CU budget and a 5
          MiB limit in a 200 ms slot. It holds compute costs fixed as more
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
          At full adoption across the current sample, the 12 KiB model skipped{" "}
          {fmt(day.scenarios[3].byteLimited12)} otherwise eligible transactions
          for block space and {fmt(day.scenarios[3].cuLimited12)} for compute.
          We use observed execution CU as a proxy and omit extra verification
          costs. This cannot establish 200 ms execution time. At full adoption,{" "}
          {fmt(peak.scenarios[3].unencodable)} peak-slot transactions could not
          be rebuilt and were excluded from both shred estimates. Shred
          estimates use the same transactions before applying size caps, with 56
          bytes of entry overhead per transaction and 963 payload bytes per data
          shred. Actual entry boundaries and padding are unknown. Packing skips
          transactions without compute data. The current sample had{" "}
          {fmt(day.missingCu)} such transactions.
        </p>
        <div className={s.links}>
          <a
            href={source + "/blob/main/replay/laserstream/pilot-2026-12-26.md"}
          >
            Read the 1,000-block pilot report ↗
          </a>
          <a href={source + "/tree/main/replay/laserstream"}>
            Reproduce the benchmark ↗
          </a>
          <a href="#block-capacity">Compare block capacity ↓</a>
        </div>
      </section>
      <div className={`replay-section bench-section ${s.root}`}>
        <TokenRecurrence />
        <ProgramRanking
          samples={[
            ...(sameWindow ? [day] : [day, week]).map((w, i) => ({
              label: "Stream · " + windowLabel(i),
              dataset: "/laserstream.json",
              first: utc(w.firstTime),
              last: utc(w.lastTime),
              rows: w.programs,
            })),
            {
              label: "Weekly RPC",
              dataset: "/mainnet-week.json",
              first: study.start.slice(0, 10),
              last: study.days.at(-1)!.date,
              rows: programs,
            },
          ]}
        />
        <TokenHoldout />
        <TokenConcentration />
        <TokenControls />
        {replay && replay.blocks > 0 ? (
          <section id="squads-signers" aria-labelledby="squads-title">
            <h3 id="squads-title">
              {replay.program} · signatures per transaction
            </h3>
            <ProviderByline dataset="/mainnet-week.json" />
            <p className="sim-sub">
              Separate weekly RPC replay · {study.start.slice(0, 10)} through{" "}
              {study.days.at(-1)!.date} UTC. We rechecked {fmt(replay.blocks)}{" "}
              sampled blocks with direct calls. Signers count signatures on each
              transaction. A multisig proposal can collect approvals across
              multiple transactions.
            </p>
            <TableScroll>
              <table
                className="replay-table"
                aria-label="Weekly RPC signer counts by transaction"
              >
                <thead>
                  <tr>
                    <th scope="col">Signers</th>
                    {[
                      "Modeled",
                      "Succeeded on mainnet",
                      "Over 8 KiB",
                      "Newly fit at 12 KiB",
                      "Over 12 KiB",
                    ].map((label) => (
                      <th key={label} scope="col" className="num">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(replay.signers).map(([signers, c]) => (
                    <tr key={signers}>
                      <th scope="row">{signers}</th>
                      {[
                        c.measured,
                        c.successful,
                        c.over8192,
                        c.over8192 - c.over12288,
                        c.over12288,
                      ].map((n, i) => (
                        <td className="num" key={i}>
                          {fmt(n)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <p className="replay-footnote">
              Success describes the original transaction. The 8 and 12 KiB
              columns model ML-DSA-44 sizes.{" "}
              <a href="/mainnet-week.json">Weekly evidence ↗</a>
            </p>
          </section>
        ) : (
          <p id="squads-signers">
            This weekly sample has no Squads v4 signer breakdown.
          </p>
        )}
      </div>
    </>
  );
}
