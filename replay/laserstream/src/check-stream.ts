import { DatabaseSync } from "node:sqlite";
import { deepStrictEqual } from "node:assert";
import { getBlock, redact, rpcCall } from "./rpc.ts";
import { summarizeSlot } from "./slot.ts";
async function check() {
  const db = new DatabaseSync("out/mainnet.sqlite", { readOnly: true });
  try {
    db.exec("BEGIN");
    const selected = db
      .prepare("SELECT slot FROM slots ORDER BY slot")
      .all()
      .map((row) => Number(row.slot));
    if (!selected.length) throw Error("No finalized slots");
    const peak = Number(
      db
        .prepare(
          "SELECT slot FROM slots ORDER BY json_extract(result,'$.observedCu') DESC,slot LIMIT 1",
        )
        .get()!.slot,
    );
    const lookup = db.prepare("SELECT result FROM slots WHERE slot=?");
    for (const slot of new Set([
      selected[0],
      selected[Math.floor(selected.length / 2)],
      selected.at(-1)!,
      peak,
    ])) {
      const b = await getBlock(slot);
      if (!b) throw Error("Block unavailable at " + slot);
      const r = summarizeSlot(b);
      deepStrictEqual(
        r,
        JSON.parse(String(lookup.get(slot)!.result)),
        "Aggregate mismatch at " + slot,
      );
      console.log(
        "Matched finalized slot",
        slot,
        r.nonVotes,
        "non-vote transactions",
      );
    }
    if (selected.at(-1)! - selected[0] < 10000) {
      const produced = await rpcCall<number[]>("getBlocks", [
        selected[0],
        selected.at(-1),
        { commitment: "finalized" },
      ]);
      const seen = new Set(selected);
      console.log(
        "Produced blocks absent from sample:",
        produced.filter((s) => !seen.has(s)).length,
        "of",
        produced.length,
      );
    }
  } finally {
    db.close();
  }
}
check().catch((e) => {
  console.error(redact(String(e)));
  process.exitCode = 1;
});
