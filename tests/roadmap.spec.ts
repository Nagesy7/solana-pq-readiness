import { expect, test } from "@playwright/test";
import { readiness } from "../lib/readiness";
import { checked, past, planned, upgrades } from "../lib/roadmap";

test("the roadmap separates what happened from what is planned", async ({
  page,
}) => {
  await page.goto("/roadmap/");
  const lists = page.locator("#roadmap-timeline ol");
  await expect(lists.nth(0).locator("li")).toHaveCount(past.length);
  await expect(lists.nth(1).locator("li")).toHaveCount(planned.length);
  await expect(lists.nth(0)).not.toContainText("Planned");
  for (const text of await lists.nth(1).locator("li").allTextContents())
    expect(text).toContain("Planned");
  await expect(page.locator("#roadmap-timeline")).toContainText(checked);
  // The page says that no upgrade is active on mainnet.
  await expect(
    page.locator("#upgrade-progress tbody").first().locator("tr"),
  ).toHaveCount(upgrades.length);
  for (const { name, steps } of upgrades)
    expect(steps.at(-1)!.text, name).toBe("Off");
});

test("the roadmap counts V2 readers from the published index", async ({
  page,
}) => {
  await page.goto("/roadmap/");
  await expect(page.locator("#pq-roadmap")).toContainText(
    `Direct reader tests cover ${readiness.readers.tested} scored readers, and ${readiness.readers.passed} of them`,
  );
  await expect(page.locator("#pq-roadmap")).toContainText(
    `The index classifies ${readiness.readers.indirect} more as dependency-only`,
  );
  await expect(
    page
      .locator("#pq-roadmap")
      .getByRole("link", { name: "See scoped reader checks" }),
  ).toHaveAttribute("href", "/interop/#direct-readers");
});

test("old roadmap links in the research page reach the new page", async ({
  page,
}) => {
  await page.goto("/research/#pq-roadmap");
  await expect(page).toHaveURL("/roadmap/#pq-roadmap");
});
