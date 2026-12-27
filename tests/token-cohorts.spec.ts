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
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
