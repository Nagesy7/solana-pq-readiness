import data from "../../data/token-holdout.json";
import { ProviderByline } from "./Providers";
import s from "./LaserStream.module.css";

const fmt = (n: number) => n.toLocaleString("en-US");
const rate = ({ over12288, measured }: typeof data.all) =>
  measured ? ((100 * over12288) / measured).toFixed(2) + "%" : "—";

export default function TokenHoldout() {
  const { top, peers, all, pairs } = data;
  const largestTwo = pairs
    .map((p) => p.top.over12288)
    .sort((a, b) => b - a)
    .slice(0, 2);
  return (
    <figure id="token-holdout" className={s.chart}>
      <figcaption>
        <strong>Token-2022 · Overflow in the busiest blocks</strong>
        <a href="/token-holdout.json">Block pairs and volume groups ↗</a>
      </figcaption>
      <div className={s.credit}>
        <ProviderByline dataset="/laserstream.json" />
      </div>
      <p>
        We ranked a separate window of {fmt(all.blocks)} blocks by the number of
        transactions that called Token-2022 directly. In the busiest{" "}
        {top.blocks}, two blocks accounted for {largestTwo[0] + largestTwo[1]}{" "}
        of {top.over12288} modeled overflows. The busiest block had{" "}
        {pairs[0].top.measured} direct transactions and {pairs[0].top.over12288}{" "}
        overflows.
      </p>
      {(
        [
          ["Busiest blocks", top],
          ["Comparison blocks", peers],
          ["All blocks in this window", all],
        ] as const
      ).map(([label, group]) => (
        <div key={label}>
          <div className={s.range}>
            <span>{label}</span>
            <strong>
              {fmt(group.over12288)} of {fmt(group.measured)} · {rate(group)}
            </strong>
          </div>
          <div className={s.track} aria-hidden="true">
            <i style={{ left: 0, width: rate(group) }} />
          </div>
        </div>
      ))}
      <p>
        These shares count direct Token-2022 transactions above 12 KiB if every
        signer uses ML-DSA-44. The comparison blocks had fewer direct
        transactions. This comparison cannot establish a cause.
      </p>
      <details className={s.peakDetails}>
        <summary>Compare all blocks by Token-2022 volume</summary>
        <p>
          Slots {fmt(data.firstSlot)} to {fmt(data.lastSlot)}. We paired each
          busy block with a different block using direct transaction count,
          non-vote count, compute use and slot proximity. We excluded overflow
          counts from selection. The full window includes both groups. Within a
          pair, direct counts differed by up to{" "}
          {fmt(data.maxAbsoluteGaps.measured)}. No block reached 168 direct
          transactions, the minimum in the earlier ten peak blocks.
        </p>
        {data.bins.map((group, i) => {
          const next = data.bins[i + 1]?.minimum;
          const range =
            next === undefined
              ? group.minimum + "+"
              : next === group.minimum + 1
                ? group.minimum
                : group.minimum + "–" + (next - 1);
          return (
            <div key={group.minimum} className={s.range}>
              <span>
                {range} direct · {fmt(group.blocks)} blocks
              </span>
              <strong>
                {group.measured
                  ? fmt(group.over12288) +
                    " of " +
                    fmt(group.measured) +
                    " · " +
                    rate(group)
                  : "No direct transactions"}
              </strong>
            </div>
          );
        })}
      </details>
    </figure>
  );
}
