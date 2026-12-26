import data from "../../public/fee-stress.json";
import TableScroll from "../TableScroll";
import { ProviderByline } from "./ProviderCredits";
import s from "./Week.module.css";
import styles from "./Pressure.module.css";

const fmt = (n: number) => n.toLocaleString("en-US");
const rate = (lamports: number, denominator: number) =>
  (lamports / denominator).toFixed(3);
const sol = (lamports: number) => (lamports / 1e9).toFixed(5);
const full8 = data.scenarios.find(
  (row) => row.adoption === 100 && row.cap === 8192,
)!;
const full12 = data.scenarios.find(
  (row) => row.adoption === 100 && row.cap === 12288,
)!;
const fewerOverCap =
  full8.modeled.excluded.overCap - full12.modeled.excluded.overCap;
const moreByteDrops =
  full12.modeled.excluded.byteLimited - full8.modeled.excluded.byteLimited;
const packedDelta = full12.modeled.packed - full8.modeled.packed;
const leaderDelta =
  full12.modeled.leaderLamports - full8.modeled.leaderLamports;

export default function FeeStress() {
  return (
    <section
      id="fee-stress"
      className={`replay-section bench-section ${s.root} ${styles.root}`}
      aria-labelledby="fee-stress-heading"
    >
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">Fixed constrained-slot replay</div>
          <h2 id="fee-stress-heading">When bytes crowd out fee-paying flows</h2>
          <p className="sim-sub">
            This fixed interval contains {fmt(data.observedBlocks)} consecutive
            finalized RPC results. {fmt(data.blocks)} were constrained under at
            least one modeled wire-size or CU case. We re-fetched fees for{" "}
            {fmt(data.rows)} non-votes in those selected blocks.
          </p>
        </div>
        <a className="replay-repo-btn" href="/fee-stress.json">
          Download evidence (JSON) ↗
        </a>
      </div>
      <ProviderByline dataset="/fee-stress.json" />
      <div className={s.panel}>
        <strong>
          At 100% PQ adoption, changing the modeled cap from 8 KiB to 12 KiB
          leaves {fmt(fewerOverCap)} fewer flows over the transaction cap and
          {fmt(moreByteDrops)} more at the block byte budget.
        </strong>
        <p className="sim-sub">
          In this conditional replay, the 12 KiB row packed{" "}
          {fmt(Math.abs(packedDelta))} fewer flows and its observed-fee leader
          proxy was {(Math.abs(leaderDelta) / 1e9).toFixed(9)} SOL{" "}
          {leaderDelta >= 0 ? "higher" : "lower"} than the 8 KiB row.
        </p>
      </div>
      <p className="replay-footnote">
        Selection is the union across the eight rows below. The table compares
        each modeled row with the original-wire packing of the same 113 blocks.
      </p>
      <TableScroll>
        <table
          className="replay-table"
          aria-label="Conditional fee density in constrained blocks"
        >
          <thead>
            <tr>
              <th scope="col">PQ share</th>
              <th scope="col">Wire cap</th>
              {[
                "Packed",
                "Leader SOL",
                "Lamports / B",
                "Lamports / CU",
                "Over cap",
                "Byte drops",
                "CU drops",
                "Constrained blocks",
              ].map((label) => (
                <th key={label} scope="col" className="num">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.scenarios.map((scenario) => {
              const original = data.baseline.find(
                (row) => row.cap === scenario.cap,
              )!;
              const row = scenario.modeled;
              return (
                <tr key={scenario.adoption + "-" + scenario.cap}>
                  <th scope="row">{scenario.adoption}%</th>
                  <td>{scenario.cap / 1024} KiB</td>
                  {[
                    fmt(row.packed),
                    sol(row.leaderLamports),
                    rate(row.leaderLamports, row.packedBytes),
                    rate(row.leaderLamports, row.packedCu),
                    fmt(row.excluded.overCap),
                    fmt(row.excluded.byteLimited),
                    fmt(row.excluded.cuLimited),
                    fmt(scenario.byteLimitedBlocks + scenario.cuLimitedBlocks),
                  ].map((value, i) => (
                    <td key={i} className="num">
                      {value}
                    </td>
                  ))}
                  <td className="sr-only">
                    Original-wire baseline packed {fmt(original.packed)} with{" "}
                    {sol(original.leaderLamports)} SOL in leader fees.
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
      <details className={s.details}>
        <summary>
          What this conditional fee replay does and does not show
        </summary>
        <p className="sim-sub">
          We keep observed transaction order, execution CU and paid transaction
          fees, then model byte limits, a 100M execution-CU budget and 5 MiB of
          entries. Leader fees subtract 2,500 lamports per charged signature.
          Tips and votes are excluded. This does not estimate a network-wide fee
          market, bidding, replacement demand, scheduling, extra verification
          work or future leader revenue.
        </p>
      </details>
    </section>
  );
}
