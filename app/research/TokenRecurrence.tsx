import { total as placement } from "../../replay/laserstream/token-placement.json";
import { earlier, later } from "../../replay/laserstream/token-recurrence.json";
import { ProviderByline } from "./Providers";
import s from "./LaserStream.module.css";

const fmt = (n: number) => n.toLocaleString("en-US");

export default function TokenRecurrence() {
  const four = later.top.four.count + later.peer.four.count;
  const total = later.top.over12288 + later.peer.over12288;
  return (
    <figure id="token-recurrence" className={s.chart}>
      <figcaption>
        <strong>Token-2022 · Did the seven-signer pattern repeat?</strong>
        <a href="/token-recurrence.json">Replay data ↗</a>
      </figcaption>
      <div className={s.credit}>
        <ProviderByline dataset="/laserstream.json" />
      </div>
      <p>
        In the first replay, {earlier.top.seven.count} transactions had seven
        signers, all in {earlier.top.seven.blocks} blocks. In the next replay,
        none did. Four-signer transactions accounted for {four} of {total}{" "}
        modeled overflows in that second sample.
      </p>
      <p>
        Each bar groups transactions above the modeled 12 KiB limit by signer
        count. We replayed the ten busiest blocks for direct Token-2022
        transactions and ten comparison blocks from each window.
      </p>
      {(
        [
          ["First", earlier],
          ["Second", later],
        ] as const
      ).map(([label, group]) => {
        const over = group.top.over12288 + group.peer.over12288;
        const seven = group.top.seven.count + group.peer.seven.count;
        const four = group.top.four.count + group.peer.four.count;
        return (
          <div key={label}>
            <div className={s.range}>
              <span>
                {label} · {fmt(group.lastSlot - group.firstSlot + 1)} slots
              </span>
              <strong>{over} overflows in 20 blocks</strong>
            </div>
            <div className={s.track} aria-hidden="true">
              <i
                style={{
                  left: (100 * (seven + four)) / over + "%",
                  right: 0,
                  background: "var(--muted)",
                }}
              />
              <i style={{ left: 0, width: (100 * seven) / over + "%" }} />
              <i
                style={{
                  left: (100 * seven) / over + "%",
                  width: (100 * four) / over + "%",
                  background: "var(--ink)",
                }}
              />
            </div>
            <div className={s.range}>
              <span style={{ color: "var(--mint)" }}>7 signers · {seven}</span>
              <span style={{ color: "var(--ink)" }}>4 signers · {four}</span>
              <span>Other · {over - seven - four}</span>
            </div>
          </div>
        );
      })}
      <details className={s.peakDetails}>
        <summary>Inspect all four groups</summary>
        <p>
          Helius LaserStream supplied the block counts. We replayed finalized
          blocks from Solana public RPC. Each group below shows modeled
          overflows among direct Token-2022 transactions, assuming all signers
          use ML-DSA-44.
        </p>
        {(
          [
            ["First · busiest", earlier.top],
            ["First · comparison", earlier.peer],
            ["Second · busiest", later.top],
            ["Second · comparison", later.peer],
          ] as const
        ).map(([label, g]) => (
          <div key={label} className={s.range}>
            <span>{label}</span>
            <strong>
              {g.over12288} of {fmt(g.measured)} · {g.successfulOver12288}{" "}
              originally succeeded
            </strong>
          </div>
        ))}
        <p>
          We matched on direct transaction volume, non-vote count, compute use
          and slot proximity. Direct counts differed by up to 95 within a pair
          in the second window. These selected blocks cannot establish a
          network-wide trend or identify which signers could change.
        </p>
      </details>
      <details className={s.peakDetails}>
        <summary>How many PQ signers fit if every signer stays?</summary>
        <p>
          Across both replays, {fmt(placement.transactions)} transactions
          exceeded 12 KiB with all signers using ML-DSA-44. We kept each rebuilt
          message and every signer, allowing a mix of ML-DSA-44 and Ed25519.
        </p>
        {(
          [
            ["8 KiB", placement.capacity8],
            ["12 KiB", placement.capacity12],
          ] as const
        ).map(([label, counts]) => (
          <div className={s.range} key={label}>
            <strong>{label} limit</strong>
            <span>
              {counts
                .map((count, n) =>
                  count
                    ? fmt(count) +
                      " fit at most " +
                      n +
                      " PQ signer" +
                      (n === 1 ? "" : "s")
                    : "",
                )
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
        ))}
        <p>
          In {fmt(placement.allNonPayersInAuthorityPosition)} of{" "}
          {fmt(placement.transactions)} transactions, every signer other than
          the fee payer appeared as the third account (authority) in a direct
          Token-2022 Burn, BurnChecked or CloseAccount instruction. We found
          these layouts in {fmt(placement.withLayout)} transactions. We excluded
          any extra multisig signer accounts from this count. The positions
          alone cannot establish whether a signer can be replaced.
        </p>
        <a href="/token-placement.json">Signer counts and capacity data ↗</a>
      </details>
    </figure>
  );
}
