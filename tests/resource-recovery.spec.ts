import { expect, test, type Page } from "@playwright/test";
import saved from "../public/replay-examples.json";

// Keep the first response pending until the client cancels it. A retry gets
// the real exported file, with no external requests or network timing races.
async function stallOnce(page: Page, pattern: string) {
  await page.clock.install();
  await page.route(pattern, () => {}, { times: 1 });
  return { started: page.waitForRequest(pattern) };
}

async function reachTimeout(page: Page) {
  await page.clock.fastForward(8_500);
}

for (const path of ["/", "/constellation/"]) {
  test(
    path + " retries stalled evidence for the same row",
    async ({ page }) => {
      const { started } = await stallOnce(page, "**/evidence/*.json");
      await page.goto(path);
      await page.locator("#rows .row").first().click();
      await started;
      await expect(page.locator("#rows .details")).toContainText(
        "Loading evidence",
      );
      await reachTimeout(page);
      const retry = page.getByRole("button", { name: "Retry", exact: true });
      await expect(retry).toBeVisible();
      await retry.click();
      await expect(page.locator("#rows .check")).toHaveCount(5);
    },
  );
}

test("Pulse retries the archive without losing the selected category", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const { started } = await stallOnce(page, "**/pulse-history.json");
  await page.goto("/pulse/?category=project&archive=1");
  await started;
  await expect(page.getByText("Loading archive")).toBeVisible();
  const status = page.getByRole("link", {
    name: "Solana Status ↗",
    exact: true,
  });
  expect((await status.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await reachTimeout(page);
  const retry = page.getByRole("button", { name: "Retry archive" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(
    page.getByText("Each source link opens the reviewed snapshot."),
  ).toBeVisible();
  await expect(page).toHaveURL(/category=project&archive=1/);
});

test("saved transaction timeout allows a local retry without RPC", async ({
  page,
}) => {
  const { started } = await stallOnce(page, "**/replay-examples.json");
  const calls: string[] = [];
  await page.route("https://**", (route) => {
    if (route.request().method() === "POST") calls.push(route.request().url());
    return route.abort();
  });
  await page.goto("/transactions/?sig=" + Object.keys(saved)[0] + "#inspector");
  await started;
  await reachTimeout(page);
  await expect(page.locator("#inspector [role=alert]")).toContainText(
    "Check size to retry",
  );
  await page.getByRole("button", { name: "Check size" }).click();
  await expect(page.getByTestId("inspection")).toBeVisible();
  expect(calls).toEqual([]);
});

test("slot comparison can reuse the same local file after a reference timeout", async ({
  page,
}) => {
  const { started } = await stallOnce(page, "**/mainnet-week-slots.csv");
  await page.goto("/research/#data-providers");
  const section = page.locator("#data-providers");
  await section.getByText("Compare another provider’s slots").click();
  const field = section.locator("input[type=file]");
  const local = "public/mainnet-week-slots.csv";
  await field.setInputFiles(local);
  await started;
  await reachTimeout(page);
  await expect(field).toBeEnabled();
  await expect(section.getByRole("status")).toContainText("reference CSV");
  await field.setInputFiles(local);
  await expect(section.getByRole("status")).toContainText("0 different rows");
});
