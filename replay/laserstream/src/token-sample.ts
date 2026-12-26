import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

import { b58decode } from "./base58.ts";
import { authorize } from "./budget.ts";
import { measureTx, PROGRAMS } from "./model.ts";
import { decodeWireTransaction, eq } from "./wire.ts";
import { rpcCall, transactionInput, type RpcTransaction } from "./rpc.ts";
if (process.argv[2] !== "--fetch")
  throw Error("Use --fetch to reserve and fetch the frozen sample");
const dir = "out/token-study/";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const tok = b58decode(PROGRAMS["Token-2022"][0]);

const expected: [number, string][] = JSON.parse(
  readFileSync(
    new URL("../fixtures/token-slots.json", import.meta.url),
    "utf8",
  ),
);
assert.equal(
  sha(JSON.stringify(expected)),
  "06b0fdbbc876d2fb26fe9d9e2dc9cd5af9f0f86fccbdab7a3bd0477476a64a02",
);

const samples = expected.map(([s]) => s);
const pins = new Map(expected);
const manifest = JSON.stringify(samples);
if (existsSync(dir + "slots.json"))
  assert.equal(readFileSync(dir + "slots.json", "utf8"), manifest);
else writeFileSync(dir + "slots.json", manifest, { flag: "wx" });
const pending = samples.filter((s) => {
  if (!existsSync(dir + s + ".json")) return true;
  assert.equal(
    sha(readFileSync(dir + s + ".json", "utf8")),
    pins.get(s),
    "Changed cached sample",
  );
  return false;
});
if (pending.length) {
  // The journal tracks RPC reservations. The manifest pins the study inputs.
  const db = new DatabaseSync("out/mainnet.sqlite", { timeout: 5000 });
  try {
    await authorize(db, pending.length, false, "week");
  } finally {
    db.close();
  }
}
let n = 0;
for (const slot of pending) {
  const b = await rpcCall<{
    blockhash: string;
    transactions: RpcTransaction[];
  }>(
    "getBlock",
    [
      slot,
      {
        encoding: "base64",
        maxSupportedTransactionVersion: 1,
        transactionDetails: "full",
        rewards: false,
        commitment: "finalized",
      },
    ],
    1,
  );

  const rows = [];
  for (const [i, t] of b.transactions.entries()) {
    const tx = transactionInput(t, slot),
      m = measureTx(i, tx, "instructions");
    if (!m) continue;
    assert(m.sizes.all !== null);
    const d = decodeWireTransaction(tx.raw, tx.rpcVersion);
    const keys = [
      ...d.staticKeys,
      ...tx.meta.loadedWritable,
      ...tx.meta.loadedReadonly,
    ];
    const tags = d.instructions.flatMap((ix, j) =>
      eq(keys[ix.programIdIndex], tok) ? [[j, ix.data[0] ?? -1]] : [],
    );
    const {
      signers,
      version,
      oneOffSigners,
      unfundedSigners,
      messageBytes,
      altAddressesInlined,
      succeeded,
      programs,
    } = m;
    rows.push({
      signers,
      version,
      oneOffSigners,
      unfundedSigners,
      messageBytes,
      altAddressesInlined,
      succeeded,
      programs,
      tags,
      bytes: m.sizes.all,
    });
  }
  const artifact = JSON.stringify({ slot, hash: b.blockhash, rows });
  assert.equal(
    sha(artifact),
    pins.get(slot),
    "Frozen block or derived rows changed",
  );
  writeFileSync(dir + slot + ".json", artifact, { flag: "wx", mode: 0o600 });
  if (++n % 20 === 0) console.log(n, "verified");
}
