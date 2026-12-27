"use client";
import { useState } from "react";
import data from "../../public/fee-order.json";
import { ProviderByline } from "./ProviderCredits";
import s from "./OrderSensitivity.module.css";

const modes = [
  ["observed", "Observed order"],
  ["leader-proxy-descending", "Highest modeled fee first"],
  ["reverse", "Reverse order"],
] as const;
const shares = ["10", "25", "50", "100"] as const;
const fmt = (n: number) =>
  n.toLocaleString("en-US", { signDisplay: "exceptZero" });
const scale = Math.max(
  ...Object.values(data.results).flatMap((rows) =>
    Object.values(rows).map((r) => Math.abs(r.packedDelta)),
  ),
);
export default function OrderSensitivity() {
  const [share, setShare] = useState<(typeof shares)[number]>("100");
  const original = data.results.observed[share].packedDelta;
  return (
    <section className={s.root} id="fee-order" aria-labelledby="order-title">
      <div className="replay-head">
        <div>
          <div className="sim-eyebrow">
            Ordering sensitivity · {data.reference.selectedBlocks} constrained
            blocks
          </div>
          <h3 id="order-title">Does transaction order change the result?</h3>
          <p className="sim-sub">
            Keep the same blocks and fees. Compare how many more or fewer
            transactions fit at 12 KiB than at 8 KiB.
          </p>
        </div>
        <a className="replay-repo-btn" href="/fee-order.json">
          Order data (JSON) ↗
        </a>
      </div>
      <ProviderByline dataset="/fee-order.json" />
      <div className={s.panel}>
        <div className={s.toolbar}>
          <span>PQ adoption</span>
          <div role="group" aria-label="Order adoption">
            {shares.map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={k === share}
                onClick={() => setShare(k)}
              >
                {k}%
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <p className={s.summary}>
            At {share}% adoption,{" "}
            <strong>
              {Math.abs(original).toLocaleString("en-US")}{" "}
              {original < 0 ? "fewer" : "more"}
            </strong>{" "}
            transactions fit in observed order.
          </p>
          <div className={s.axis}>
            <span>← Fewer packed</span>
            <span>More packed →</span>
          </div>
          {modes.map(([key, title]) => {
            const row = data.results[key][share],
              delta = row.packedDelta;
            return (
              <div key={key} className={s.row}>
                <div className={s.label}>
                  <b>{title}</b>
                  <strong>{fmt(delta)}</strong>
                </div>
                <div aria-hidden="true" className={s.track}>
                  <i
                    style={{
                      width: (Math.abs(delta) / scale) * 49 + "%",
                      ...(delta < 0
                        ? { right: "50%", background: "var(--violet)" }
                        : { left: "50%" }),
                    }}
                  />
                </div>
                <small>
                  Leader fee proxy {row.leaderLamportsDelta > 0 ? "+" : ""}
                  {(row.leaderLamportsDelta / 1e9).toFixed(9)} SOL
                </small>
              </div>
            );
          })}
        </div>
      </div>
      <p className="replay-footnote">
        The center line marks zero. Each bar uses the same scale. The two
        synthetic orderings test sensitivity to sequence within each block. The
        fee proxy excludes tips and does not predict actual revenue.
      </p>
    </section>
  );
}
