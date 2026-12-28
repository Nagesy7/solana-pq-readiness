import { expect, test, type Page } from "@playwright/test";

const indexedRepository = "anza-xyz/agave";
const unlistedRepository = "private-example/offline-check";

const feed = (repo = indexedRepository) => ({
  schemaVersion: 1,
  nodes: [[repo, 92, "Track 1"]],
  validators: [],
  gates: [],
});

async function openSearch(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Search SolPQ" }).click();
  return page.getByRole("dialog", { name: "Search SolPQ" });
}

test.describe("quick search feed recovery", () => {
  test("does not call an indexed repository unlisted when the feed returns 503", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.route("**/search.json", (route) =>
      route.fulfill({ status: 503, body: "unavailable" }),
    );

    const dialog = await openSearch(page);
    const input = dialog.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill(indexedRepository);

    await expect(dialog.getByText("Infrastructure unavailable.")).toBeVisible();
    await expect(dialog).not.toContainText("Unlisted repository");
    const retry = dialog.getByRole("button", { name: "Retry search" });
    // The compact header's icon-only width must not clip the retry label.
    expect(
      await retry.evaluate((button) => {
        const label = document.createRange();
        label.selectNodeContents(button);
        return label.getClientRects().length;
      }),
    ).toBe(1);
    await expect(
      dialog.getByRole("link", { name: /Check locally/ }),
    ).toHaveCount(0);
    expect(
      requests
        .map(decodeURIComponent)
        .some((url) => url.includes(indexedRepository)),
    ).toBe(false);
  });

  test("preserves the query while retrying, then supports keyboard selection", async ({
    page,
  }) => {
    let attempts = 0;
    await page.route("**/search.json", (route) => {
      attempts += 1;
      return attempts === 1
        ? route.fulfill({ status: 503, body: "unavailable" })
        : route.fulfill({ json: feed() });
    });

    const dialog = await openSearch(page);
    const input = dialog.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill(indexedRepository);
    await expect(dialog.getByText("Infrastructure unavailable.")).toBeVisible();

    await dialog.getByRole("button", { name: "Retry search" }).click();
    await expect(input).toHaveValue(indexedRepository);
    const result = dialog.getByRole("option", {
      name: /Report anza-xyz\/agave/,
    });
    await expect(result).toBeVisible();
    await expect(input).toBeFocused();
    await input.press("Enter");
    await expect(page).toHaveURL(/\/repositories\/anza-xyz\/agave\/$/);
  });

  test("retries a stalled feed after eight seconds", async ({ page }) => {
    let attempts = 0;
    await page.route("**/search.json", async (route) => {
      if (++attempts > 1) await route.fulfill({ json: feed() });
    });
    await page.clock.install();

    const dialog = await openSearch(page);
    const input = dialog.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill(indexedRepository);
    await expect(dialog.locator('[role="listbox"]')).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await page.clock.fastForward(8_001);
    await expect(dialog.getByText("Infrastructure unavailable.")).toBeVisible();
    await expect(dialog).not.toContainText("Unlisted repository");
    await dialog.getByRole("button", { name: "Retry search" }).click();
    await expect(input).toHaveValue(indexedRepository);
    await expect(dialog.getByRole("listbox")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(
      dialog.getByRole("option", { name: /Report anza-xyz\/agave/ }),
    ).toBeVisible();
    expect(attempts).toBe(2);
  });

  test("aborts a stale request across close and reopen", async ({ page }) => {
    let requestCount = 0;
    let releaseStale: (() => void) | undefined;
    const stale = new Promise<void>((resolve) => (releaseStale = resolve));
    await page.route("**/search.json", async (route) => {
      requestCount += 1;
      if (requestCount === 1) {
        await stale;
        await route.fulfill({ json: feed("stale-secret/repo") });
      } else {
        await route.fulfill({ json: feed() });
      }
    });

    const dialog = await openSearch(page);
    const input = dialog.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill("stale-secret/repo");
    await expect(
      dialog.getByText("Loading infrastructure index"),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Close search" }).click();
    await page.getByRole("button", { name: "Search SolPQ" }).click();
    await input.fill("anza-xyz/agave");
    await expect(
      dialog.getByRole("option", { name: /Report anza-xyz\/agave/ }),
    ).toBeVisible();
    expect(requestCount).toBe(2);

    releaseStale?.();
    await input.fill("stale-secret/repo");
    await expect(dialog.getByText("Unlisted repository")).toBeVisible();
  });

  test("keeps a genuinely unlisted repository local", async ({ page }) => {
    await page.route("**/search.json", (route) =>
      route.fulfill({ json: feed() }),
    );
    const requests: string[] = [];
    page.on("request", (r) => requests.push(decodeURIComponent(r.url())));
    const dialog = await openSearch(page);
    const input = dialog.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill(unlistedRepository);
    await expect(dialog.getByText("Unlisted repository")).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: /Check locally/ }),
    ).toHaveAttribute(
      "href",
      /#local-check\?repo=private-example%2Foffline-check$/,
    );
    expect(requests.some((url) => url.includes(unlistedRepository))).toBe(
      false,
    );
  });
});
