import { test, expect } from "@playwright/test";
import data from "../public/peak-byte-pressure.json";
test("compare pressure windows with the keyboard on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#peak-byte-pressure");
  const panel = page.locator("#peak-byte-pressure");
  const slider = panel.getByRole("slider", { name: "Window start" });
  await expect(slider).toHaveAttribute("aria-valuetext", "21:05–21:20 UTC");
  await expect(panel).toContainText("6,849");
  await expect(panel).toContainText("+37,438");
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "23:38–23:53 UTC");
  await panel.getByRole("button", { name: "10%", exact: true }).click();
  await expect(panel).toContainText("No byte exclusions");
  await panel.getByRole("button", { name: "Net packed", exact: true }).click();
  await panel.getByRole("button", { name: /Jump to peak/ }).click();
  await expect(panel.locator('[aria-live="polite"]')).toContainText("+5,173");
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", "19:53–20:08 UTC");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
test("all pressure series use the same chronological windows", () => {
  expect(data.times).toHaveLength(226);
  for (const [i, t] of data.times.entries()) {
    expect(t).toBe(
      new Date(Date.parse(data.start) + 60000 * i).toISOString().slice(11, 16),
    );
    expect(data.blocks[i]).toBeGreaterThanOrEqual(4000);
  }
  for (const series of Object.values(data.byAdoption))
    for (const metric of Object.values(series))
      expect(metric).toHaveLength(data.times.length);
  expect(
    data.byAdoption["100"].byteLimited12.filter(
      (n) => n >= data.percentile.threshold,
    ),
  ).toHaveLength(12);
});

test("block losses keep the rolling selection and use non-overlapping data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/research/#peak-byte-pressure");
  const panel = page.locator("#peak-byte-pressure");
  await panel.getByRole("button", { name: "Block losses" }).click();
  const slider = panel.getByRole("slider", {
    name: "Non-overlapping interval",
  });
  await expect(slider).toHaveAttribute("aria-valuetext", "21:08–21:23 UTC");
  await expect(panel).toContainText("+37,648");
  await expect(panel).toContainText("+637,501");
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "23:38–23:53 UTC");
  await panel.getByRole("button", { name: "10%", exact: true }).click();
  await expect(panel).toContainText("No blocks packed fewer transactions");
  await expect(panel).toContainText("+64,117");
  await expect(
    panel.locator('a[href="/packing-distribution.json"]'),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await panel.getByRole("button", { name: "Net packed" }).click();
  await expect(panel.getByRole("slider")).toHaveAttribute(
    "aria-valuetext",
    "21:05–21:20 UTC",
  );
});

test("disjoint block totals reconcile with the matching rolling windows", async ({
  request,
}) => {
  const response = await request.get("/packing-distribution.json");
  const report = await response.json();
  expect(report.source).toBe(data.source);
  expect(report.support).toEqual(data.support);
  expect(report.intervals).toHaveLength(16);
  for (const [i, row] of report.intervals.entries()) {
    const offset = i * report.windowMinutes;
    expect(row.start.slice(11, 16)).toBe(data.times[offset]);
    expect(row.blocks).toBe(data.blocks[offset]);
    for (const [key, series] of Object.entries(data.byAdoption)) {
      const slice = row.scenarios[key];
      expect(slice.packedDelta).toBe(series.packedDelta[offset]);
      expect(slice.grossGain - slice.grossLoss).toBe(slice.packedDelta);
      expect(
        slice.negativeBlocks + slice.positiveBlocks + slice.tiedBlocks,
      ).toBe(row.blocks);
    }
  }
});
