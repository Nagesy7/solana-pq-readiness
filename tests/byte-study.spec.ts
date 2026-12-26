import { expect, test } from "@playwright/test";
import sample from "../public/byte-study.json";

test("two-signer components and lookup cohorts reconcile", async ({
  request,
}) => {
  expect(await (await request.get("/byte-study.json")).json()).toEqual(sample);
  expect(sample.lastSlot - sample.firstSlot + 1).toBe(sample.blocks);
  expect(sample.slotRowsSha256).toMatch(/^[a-f0-9]{64}$/);
  expect(sample.measured).toBeGreaterThanOrEqual(sample.all.count);
  for (const key of ["count", "over8192", "over12288"] as const)
    expect(sample.lookup[key] + sample.static[key]).toBe(sample.all[key]);
  for (const group of [sample.all, sample.static, sample.lookup]) {
    const b = group.bytes;
    expect(group.count).toBeGreaterThanOrEqual(group.over8192);
    expect(group.over8192).toBeGreaterThanOrEqual(group.over12288);
    expect(b.signerSlots.total).toBe(7468 * group.count);
    expect(b.message.total).toBe(
      b.framing.total +
        b.staticKeys.total +
        b.loadedKeys.total +
        b.instructionHeaders.total +
        b.instructionIndexes.total +
        b.instructionData.total,
    );
    expect(b.wire.total).toBe(b.message.total + b.signerSlots.total);
    for (const k of Object.keys(b) as (keyof typeof b)[]) {
      expect(b[k].p95).toBeGreaterThanOrEqual(b[k].p50);
      expect(sample.all.bytes[k].total).toBe(
        sample.lookup.bytes[k].total + sample.static.bytes[k].total,
      );
    }
  }
  expect(sample.static.bytes.loadedKeys.total).toBe(0);
  expect(sample.lookup.bytes.loadedKeys.total).toBeGreaterThanOrEqual(
    32 * sample.lookup.count,
  );
});
test("mobile byte breakdown filters the table and chart together", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/research/#byte-study");
  const el = page.locator("#byte-study");
  await expect(el).toBeInViewport();
  await el.locator("summary").click();
  for (const [label, group] of [
    ["No lookups", sample.static],
    ["Used lookups", sample.lookup],
    ["All", sample.all],
  ] as const) {
    await el.getByRole("button", { name: label, exact: true }).click();
    await expect(el).toContainText(
      group.count.toLocaleString("en-US") + " exceed 8 KiB",
    );
    await expect(
      el
        .getByRole("row", { name: /Loaded addresses/ })
        .locator("td")
        .last(),
    ).toHaveText(group.bytes.loadedKeys.p95.toLocaleString("en-US"));
    expect(await el.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  }
});
