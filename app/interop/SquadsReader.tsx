import rpc from "../../data/edgenet-version-ceiling.json";
import { squadsReader as reader } from "../../lib/readerEvidence";
import { resolutionHref } from "../../lib/retest";
import Command from "../CopyCommand";
import s from "./interop.module.css";

export default function SquadsReader() {
  const locked = reader.variants.find((v) => v.id === "locked");
  if (!locked) throw Error("Missing Squads baseline");
  const fixtures = locked.outcomes.filter((o) => o.format === "v2");
  const eligible = fixtures.filter((o) => o.withinRequestedVersion).length;
  const returned = (key: "max1" | "max2") =>
    rpc.transactions.filter((t) => t.versionCeiling[key] === "returned").length;
  return (
    <section className={s.block} id="squads-reader">
      <div className={s.head}>
        <h2>Squads reader</h2>
        <a href={reader.source}>Pinned source ↗</a>
      </div>
      <p>
        The smart-account-core reader asks for transactions through V
        {reader.request.maxSupportedTransactionVersion}. Even a decoder that
        reads V2 needs the RPC server to return the transaction first. This Kit
        path is separate from the repository’s web3.js lock.
      </p>
      <div className={s.probe}>
        <h3>{fixtures.length} saved V2 transactions</h3>
        <div className={s.comparison}>
          <div>
            <strong>RPC request</strong>
            <span>Within the declared version limit</span>
            <b>
              {eligible}/{fixtures.length}
            </b>
            <span>From the pinned source</span>
          </div>
          {reader.variants.map((v) => {
            const rows = v.outcomes.filter((o) => o.format === "v2");
            const decoded = rows.filter((o) => o.result === "decoded").length;
            return (
              <div key={v.id}>
                <strong>
                  {v.id === "locked" ? "Locked Kit" : "Experimental Kit"}
                </strong>
                <span>{v.version}</span>
                <b data-pass={decoded === rows.length}>
                  {decoded}/{rows.length}
                </b>
                <span>Decoded to static accounts</span>
              </div>
            );
          })}
        </div>
        <p>
          Both decoders received the bytes directly. Account resolution and the
          full application remain untested.
        </p>
        <details>
          <summary>Inspect each saved transaction</summary>
          {fixtures.map((wire) => (
            <div className={s.lock} key={wire.transaction}>
              <b>{wire.bytes.toLocaleString("en-US")} B</b>
              {reader.variants.map((v) => {
                const result = v.outcomes.find(
                  (o) => o.transaction === wire.transaction,
                );
                return (
                  <span key={v.id}>
                    {v.id === "locked" ? "Locked" : "Experimental"} ·{" "}
                    {result?.result === "decoded"
                      ? result.staticAccounts + " static accounts"
                      : (result?.stage?.replaceAll("_", " ") ?? "untested")}
                  </span>
                );
              })}
            </div>
          ))}
        </details>
        <h3>Edgenet lookup check</h3>
        <p>
          On {rpc.checkedAt.slice(0, 10)} UTC, we tested a separate set of{" "}
          {rpc.transactions.length} V2 transaction IDs from finalized slot{" "}
          {rpc.slot.toLocaleString("en-US")}. The RPC returned matching bytes in{" "}
          <strong>
            {returned("max1")}/{rpc.transactions.length}
          </strong>{" "}
          lookups with a V1 limit and{" "}
          <strong>
            {returned("max2")}/{rpc.transactions.length}
          </strong>{" "}
          with V2. Using display signatures instead produced{" "}
          <code>WrongSize</code> in{" "}
          {rpc.displaySignatureLookup.rejectedWrongSize} lookups.
        </p>
        <details>
          <summary>Reproduce both checks</summary>
          <p>
            From a reviewed SolPQ checkout, install the locked dependencies and
            run the isolated reader check. The Edgenet command makes read-only
            RPC requests.
          </p>
          <Command
            block
            label="Squads reader"
            text={
              "npm ci --ignore-scripts --prefix compat/apps &&\nnpm ci --ignore-scripts --prefix compat/js &&\nnode compat/apps/squads.mjs --compare --json"
            }
          />
          <Command
            block
            label="Edgenet version comparison"
            text="pnpm -s edgenet:current --compare-versions"
          />
        </details>
        <div className={s.links}>
          <a href={resolutionHref(reader.repo)}>Squads retest plan →</a>
          <a href="/interop.json">Fixture and RPC data (JSON) ↗</a>
        </div>
      </div>
    </section>
  );
}
