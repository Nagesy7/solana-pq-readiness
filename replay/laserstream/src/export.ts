import { DatabaseSync } from "node:sqlite";
import { writeFileSync, renameSync } from "node:fs";
import { snapshot } from "./windows.ts";
import type { SlotResult } from "./slot.ts";
const db = new DatabaseSync("out/mainnet.sqlite", { readOnly: true });
try {
  db.exec("BEGIN");
  const end = Number(db.prepare("SELECT max(time) AS t FROM slots").get()?.t);
  function* rows(): Generator<SlotResult> {
    for (const row of db
      .prepare("SELECT result FROM slots WHERE time > ? ORDER BY slot")
      .iterate(end - 604800))
      yield JSON.parse(String(row.result));
  }
  const result = snapshot(rows(), end);
  const out = process.argv[2] ?? "out/laserstream.json";
  writeFileSync(out + ".tmp", JSON.stringify(result) + "\n");
  renameSync(out + ".tmp", out);
  const {
    blocks,
    nonVotes,
    measured,
    over8192,
    over12288,
    missingCu,
    unsampledSlotNumbers,
  } = result.windows.day;
  console.log({
    blocks,
    nonVotes,
    measured,
    over8192,
    over12288,
    missingCu,
    unsampledSlotNumbers,
  });
} finally {
  db.close();
}
