import comparison from "../../data/allbridge-comparison.json";
import Command from "../CopyCommand";
import s from "./interop.module.css";

const labels: Record<string, string> = {
  locked: "Locked SDK",
  preview: "Preview SDK",
  adapted: "Preview + V2 decoder",
};

export default function ReaderComparison() {
  return (
    <article id="allbridge-comparison" className={s.probe}>
      <small>
        Allbridge reader experiment · {comparison.testedAt.slice(0, 10)} UTC
      </small>
      <h3>Can an SDK upgrade alone read V2?</h3>
      <p>
        The web3.js preview added V1 support in this replay. The existing swap
        reader still rejected every V2 transaction. Routing V2 bytes to{" "}
        <code>await TransactionV2.from(bytes)</code> preserved all seven
        transactions byte for byte.
      </p>
      <div className={s.comparison}>
        {comparison.variants.map(({ id, version, outcomes }) => {
          const exact = (v2: boolean) => {
            const rows = outcomes.filter((o) => (o.format === "v2") === v2);
            return (
              rows.filter((o) => o.result === "roundtrip").length +
              "/" +
              rows.length
            );
          };
          const v2 = outcomes.filter((o) => o.format === "v2");
          return (
            <div key={id}>
              <strong>{labels[id]}</strong>
              <small>{version}</small>
              <b
                data-pass={
                  v2.length > 0 && v2.every((o) => o.result === "roundtrip")
                }
              >
                V2 · {exact(true)}
              </b>
              <span>Legacy, V0, V1 · {exact(false)}</span>
            </div>
          );
        })}
      </div>
      <p>
        SolPQ changed the decoder in memory for the last run. This tests one
        method with simulated responses. The next step is to check how the rest
        of the application handles the returned transaction type before
        attempting a swap.
      </p>
      <Command
        block
        label="Compare Allbridge decoders"
        text={
          "npm ci --ignore-scripts --prefix compat/apps &&\nnpm ci --ignore-scripts --prefix compat/js &&\nnode compat/apps/allbridge.mjs --compare --json"
        }
      />
      <div className={s.links}>
        <a href="#allbridge-reader">Original reader results ↑</a>
        <a href="/interop.json">Per-transaction results (JSON) ↗</a>
      </div>
    </article>
  );
}
