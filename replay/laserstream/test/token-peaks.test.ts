import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizePeak } from "../src/token-peaks.ts";

test("peak report preserves aggregate counts without transaction identifiers", () => {
  const report = summarizePeak(
    [
      { slot: 1, count: 2, signers: 12, tag: 12, succeeded: true },
      { slot: 2, count: 1, signers: 4, tag: 9, succeeded: false },
    ],
    [
      { slot: 1, blockhash: "a" },
      { slot: 2, blockhash: "b" },
    ],
  );
  assert.equal(report.over12288, 3);
  assert.deepEqual(report.signerCounts, [
    { signers: 4, count: 1, successful: 0 },
    { signers: 12, count: 2, successful: 2 },
  ]);
  assert.deepEqual(report.firstTokenInstruction, [
    { tag: 9, count: 1 },
    { tag: 12, count: 2 },
  ]);
  assert.deepEqual(report.outcomes, { successful: 2, failed: 1 });
  assert.throws(() =>
    summarizePeak(
      [{ slot: 1, count: 0, signers: 1, tag: 0, succeeded: true }],
      [],
    ),
  );
});
