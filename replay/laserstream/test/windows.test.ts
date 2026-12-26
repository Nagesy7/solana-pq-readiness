import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineSamples } from "../src/offline.ts";
import { summarizeSlot } from "../src/slot.ts";
import { snapshot } from "../src/windows.ts";
import { measureTx } from "../src/model.ts";
const end = 1800000000;
const examples = offlineSamples();
const row = summarizeSlot({ ...examples[0], slot: 10, blockTime: end });
test("windows exclude the open lower boundary and weight by transaction", () => {
  const data = snapshot(
    [
      { ...row, slot: 1, time: end - 604800 },
      { ...row, slot: 2, time: end - 86400 },
      { ...row, slot: 4, time: end - 1 },
      row,
    ],
    end,
  );
  assert.equal(data.windows.day.blocks, 2);
  assert.equal(data.windows.week.blocks, 3);
  assert.equal(data.windows.week.measured, 3 * row.measured);
  assert.equal(data.windows.day.unsampledSlotNumbers, 5);
  assert.equal(data.windows.day.scenarios[3].adopted, 2 * row.nonVotes);
  assert.equal(
    data.windows.week.scenarios[3].over8192,
    data.windows.week.over8192,
  );
  assert.throws(() => snapshot([row, row], end), /unique/);
  assert.throws(() => snapshot([], end), /No finalized/);
});
test("retain only 1000 chart slots without truncating aggregates", () => {
  const data = snapshot(
    Array.from({ length: 1001 }, (_, i) => ({ ...row, slot: i + 1 })),
    end,
  );
  assert.equal(data.windows.week.blocks, 1001);
  assert.equal(data.slots.length, 1000);
  assert.equal(data.slots[0].slot, 2);
});
test("unknown compute is excluded from packing, never from wire size", () => {
  const sample = examples[0];
  const r = summarizeSlot({
    ...sample,
    blockTime: end,
    txs: sample.txs.map((t) => ({
      ...t,
      meta: { ...t.meta, computeUnitsConsumed: undefined },
    })),
  });
  assert.ok(r.measured > 0);
  assert.equal(r.missingCu, r.nonVotes);
  assert.equal(r.scenarios[3].packed12, 0);
  assert.throws(() => summarizeSlot({ ...sample, blockTime: null }), /Invalid/);
});
test("program breakdown counts top-level calls only", () => {
  let excluded = 0;
  for (const b of examples)
    for (const tx of b.txs) {
      const accounts = measureTx(0, tx)!.programs;
      const direct = measureTx(0, tx, "instructions")!.programs;
      assert.equal(direct.length, new Set(direct).size);
      for (const p of direct) assert.ok(accounts.includes(p));
      excluded += accounts.length - direct.length;
    }
  assert.ok(excluded > 0);
});
