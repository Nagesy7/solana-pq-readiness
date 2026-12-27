import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import study from "../public/mainnet-week.json";
import { slots } from "./weeklySlots";

const csv = readFileSync("public/mainnet-week-slots.csv");
const csvSha256 = createHash("sha256").update(csv).digest("hex");
if (csvSha256 !== study.provenance.csvSha256)
  throw Error("Weekly slot CSV checksum mismatch");

const rows = Array.from(slots(csv.toString()), ([slot, line]) => {
  const [, , , , measured, eight, twelve, cu] = line.split(",").map(Number);
  return { slot, measured, eight, twelve, cu };
});

function summarize(
  sample: typeof rows,
  expected: typeof study | typeof study.highLoad,
) {
  const blocks = sample.length;
  const measured = sample.reduce((sum, row) => sum + row.measured, 0);
  if (
    !blocks ||
    blocks !== expected.blocks ||
    measured !== expected.groups.all.measured
  )
    throw Error("Weekly population mismatch");
  const topBlocks = Math.ceil(blocks / 100);
  const limits = (["eight", "twelve"] as const).map((field) => {
    const kib = field === "eight" ? 8 : 12;
    const overflows = sample.reduce((sum, row) => sum + row[field], 0);
    if (
      overflows !==
      (kib === 8 ? expected.groups.all.over8192 : expected.groups.all.over12288)
    )
      throw Error("Weekly overflow total mismatch");
    const top = [...sample]
      .sort((a, b) => b[field] - a[field] || a.slot - b.slot)
      .slice(0, topBlocks);
    return {
      kib,
      affectedBlocks: sample.filter((row) => row[field] > 0).length,
      overflows,
      topOverflows: top.reduce((sum, row) => sum + row[field], 0),
      topMeasured: top.reduce((sum, row) => sum + row.measured, 0),
      peakSlot: top[0].slot,
      peakCount: top[0][field],
    };
  });
  return { blocks, measured, topBlocks, limits };
}

const busy = [...rows]
  .sort((a, b) => b.cu - a.cu || a.slot - b.slot)
  .slice(0, Math.ceil(rows.length / 10));
export const concentration = {
  schemaVersion: 1,
  source: study.source,
  attribution: study.attribution,
  cluster: study.cluster,
  commitment: study.commitment,
  start: study.start,
  endExclusive: study.endExclusive,
  csv: "/mainnet-week-slots.csv",
  csvSha256,
  scope: study.methodology.scope,
  ranking:
    "Within each sample and wire limit, take the top 1% of blocks rounded up by modeled overflow count. Lower slots win ties, including for the top 10% by execution CU.",
  all: summarize(rows, study),
  highLoad: summarize(busy, study.highLoad),
};
