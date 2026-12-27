import { test, expect } from "@playwright/test";
import type report from "../data/token-holdout.json";

test("volume-selected holdout reconciles the complete window and both groups", async ({
  page,
  request,
}) => {
  const d: typeof report = await (
    await request.get("/token-holdout.json")
  ).json();
  expect(d.firstSlot).toBe(486440000);
  expect(d.lastSlot - d.firstSlot + 1).toBe(d.all.blocks);
  expect(d.all).toEqual({ blocks: 15000, measured: 236586, over12288: 10023 });
  for (const key of ["blocks", "measured", "over12288"] as const)
    expect(d.bins.reduce((n, r) => n + r[key], 0)).toBe(d.all[key]);
  expect(new Set(d.pairs.flatMap((p) => [p.top.slot, p.peer.slot])).size).toBe(
    20,
  );
  for (const key of ["measured", "over12288"] as const) {
    expect(d.pairs.reduce((n, r) => n + r.top[key], 0)).toBe(d.top[key]);
    expect(d.pairs.reduce((n, r) => n + r.peer[key], 0)).toBe(d.peers[key]);
  }
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#token-holdout");
  const panel = page.locator("#token-holdout");
  await expect(panel).toContainText("193 of 196");
  await expect(panel).toContainText("10,023 of 236,586");
  await panel.locator("summary").click();
  await expect(panel.getByText("168+ direct · 0 blocks")).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
