import study from "../public/mainnet-week.json";
import { released } from "./reports/SdkTests";

export default function Findings() {
  const { measured, over8192, over12288 } = study.groups.all;
  const v2 = released.filter((s) => s.v2).length;
  return (
    <section className="findings" aria-label="Test results">
      <a href="/research/#mainnet-week">
        <h2>
          {((100 * over8192) / measured).toFixed(2)}% of sampled mainnet
          transactions would exceed 8 KiB with ML-DSA-44 for every signer
        </h2>
        <p>
          At 12 KiB, {(over8192 - over12288).toLocaleString("en-US")} more would
          fit and {over12288.toLocaleString("en-US")} would still be too large.
          SolPQ modeled {measured.toLocaleString("en-US")} non-vote transactions
          from {study.blocks.toLocaleString("en-US")} finalized blocks sampled
          via {study.source}, {study.start} through {study.days.at(-1)?.date}{" "}
          UTC. {study.support.statement}
        </p>
        <span>Compare limits and signer counts →</span>
      </a>
      <a href="/transactions/#sdk-tests">
        <h2>
          {v2} of the {released.length} released Solana SDKs we tested can read
          a V2 transaction
        </h2>
        <p>
          We ran finalized Edgenet transactions through published packages for
          seven languages.
        </p>
        <span>See the SDK tests →</span>
      </a>
    </section>
  );
}
