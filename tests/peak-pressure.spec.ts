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
