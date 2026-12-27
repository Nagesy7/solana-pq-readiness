import fixture from "../replay/laserstream/fixtures/token-concentration.json";
import { expect, test } from "@playwright/test";

test("Token-2022 cohort chart keeps its comparison accessible on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/research/#token-cohorts");
  const section = page.locator("#token-cohorts");
  await expect(
    section.getByRole("heading", {
      name: /what changed in token-2022 overflow/i,
    }),
  ).toBeVisible();
  await expect(section.getByText(/311 of 391/i)).toBeVisible();
  const matched = section.getByRole("button", {
    name: /match signer, version and outcome/i,
  });
  await matched.click();
  await expect(matched).toHaveAttribute("aria-pressed", "true");
  await expect(section.locator('[aria-live="polite"]')).toContainText(
    /1,189 matched rows/i,
  );
  await expect(section.getByText(/no earlier counterpart/i)).toBeVisible();
  await section
    .getByRole("button", { name: /also match first instruction/i })
    .click();
  await expect(section.locator('[aria-live="polite"]')).toContainText(
    "759 matched rows",
  );
  await expect(section.getByText("3.03%", { exact: true })).toHaveCount(2);
  const sensitivity = section.getByRole("button", {
    name: "Block sensitivity",
    exact: true,
  });
  await sensitivity.click();
  await expect(sensitivity).toHaveAttribute("aria-pressed", "true");
  await expect(
    section.getByRole("heading", { name: /sensitive is each rate/i }),
  ).toBeVisible();
  await expect(section.getByText("5.43%–7.90%", { exact: true })).toBeVisible();
  await expect(section.getByText(/102 of 153/i)).toBeVisible();
  await section.getByRole("button", { name: "Top 10", exact: true }).click();
  await expect(section.getByText(/139 of 153/i)).toBeVisible();
  await expect(section.getByText(/not a confidence interval/i)).toBeVisible();
  await expect(
    section.getByRole("link", { name: /block data/i }),
  ).toHaveAttribute("href", "/token-concentration.json");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("block sensitivity publishes the same aggregate evidence and provider disclosure", async ({
  request,
}) => {
  const report = await (await request.get("/token-concentration.json")).json();
  const parent = await (await request.get("/token-cohorts.json")).json();
  expect(report.source).toBe(parent.source);
  expect(report.support).toEqual(parent.support);
  expect(report.samples).toEqual(fixture.samples);
});
