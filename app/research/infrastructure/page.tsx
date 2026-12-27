import "../../dashboard.css";
import SiteFooter from "../../SiteFooter";
import SiteHeader from "../../SiteHeader";
import { pageMetadata, source } from "../../../lib/site";
import data from "../../../data/validator-demand.json";
import Model from "./Model";
import Telemetry from "./Telemetry";
import "./lab.css";

const path = "/research/infrastructure/";
const description =
  "Compare modeled ledger bytes at 8 and 12 KiB, then inspect disk activity collected on your Solana validator.";
export const metadata = pageMetadata(
  path,
  "Infrastructure Lab · Solana validator storage",
  description,
);
export default function Page() {
  return (
    <>
      <SiteHeader
        page="/research/"
        sections={{
          "Ledger demand": "#demand",
          "Follow-up": "#replication",
          "Drive budget": "#budget",
          "Validator I/O": "#telemetry",
          Method: "#method",
        }}
      />
      <main className="lab" id="content" tabIndex={-1}>
        <div className="lab-head">
          <div>
            <a href="/research/">Research</a> / Validator storage
          </div>
          <h1>Infrastructure Lab</h1>
          <p>{description}</p>
        </div>
        <Model />
        <Telemetry />
        <section id="method">
          <h2>How to read the results</h2>
          <p>
            Source{" "}
            <a href="/research/#data-providers">
              {data.source} · provider disclosure
            </a>
            . The two consecutive four-hour samples cover observed finalized
            mainnet blocks from {data.start.slice(0, 16).replace("T", " ")} to{" "}
            {data.end.slice(0, 16).replace("T", " ")} UTC (exclusive). Gaps can
            remain. Votes are excluded and failed transactions are included.
          </p>
          <p>
            The replay assigns transactions to PQ adoption groups by signature,
            preserves block order and skips transactions that do not fit. Both
            caps use a hypothetical 100M CU and 5 MiB per 200 ms slot with a
            56-byte allowance per packed transaction. Packed bytes exclude real
            entry boundaries, ticks, parity and FEC padding. Per-block
            percentiles use nearest ranks.
          </p>
          <p>
            Device counters include other activity on the same drive. Cache
            flushes and compaction can shift writes across sample boundaries.
            Compare matched workloads on dedicated devices before attributing a
            change to PQ.
          </p>
          <div className="lab-links">
            <a href="/validator-demand.json">Download model JSON</a>
            <a href={source + "/blob/main/scripts/validator_demand.py"}>
              Aggregation script
            </a>
            <a href={source + "/blob/main/replay/laserstream/src/packing.ts"}>
              Packing rules
            </a>
            <a href="https://docs.kernel.org/block/stat.html">Linux counters</a>
          </div>
        </section>
      </main>
      <SiteFooter kind="pq" page={path} />
    </>
  );
}
