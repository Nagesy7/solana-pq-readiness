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

test("hydration preserves a holdout disclosure press that began on the server-rendered page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  let resume!: () => void;
  const scripts = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/_next/static/**/*.js", async (route) => {
    await scripts;
    await route.continue();
  });
  const panel = page.locator("#token-holdout");
  const summary = panel.locator("summary");
  const details = panel.locator("details");
  const current = page.locator('.report-rail a[aria-current="location"]');
  try {
    await page.goto("/research/#token-holdout", { waitUntil: "commit" });
    await expect(summary).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await summary.hover();
    await expect(summary).toBeInViewport();
    await expect(current).toHaveCount(0);
    await page.mouse.down();
    await expect(summary).toBeFocused();
  } finally {
    resume();
  }

  await expect(current).toHaveAttribute("href", "#helius-mainnet");
  await expect(page.locator(".table-controls").first()).toBeVisible();
  await page.mouse.up();
  await expect(details).toHaveJSProperty("open", true);
  await expect(panel.getByText("168+ direct · 0 blocks")).toBeVisible();
  await expect(summary).toBeInViewport();
  await expect(page).toHaveURL("/research/#token-holdout");
});
