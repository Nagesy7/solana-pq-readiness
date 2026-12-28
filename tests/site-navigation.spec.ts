import { expect, test } from "@playwright/test";

test.describe("site navigation handoff", () => {
  test("moves from the sections menu to quick search with the keyboard", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sections", exact: true }).click();
    await expect(page.locator("#sections")).toBeVisible();

    await page.keyboard.press("Control+KeyK");

    await expect(page.locator("#sections")).toBeHidden();
    await expect(
      page.getByRole("dialog", { name: "Search SolPQ" }),
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Search SolPQ" }),
    ).toBeFocused();
  });

  test("searches report sections and lands on the simulator", async ({
    page,
  }) => {
    await page.goto("/transactions/?utm_source=guide");
    await page.getByRole("button", { name: "Search SolPQ" }).click();
    const dialog = page.getByRole("dialog", { name: "Search SolPQ" });
    const input = dialog.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill("Size simulator");
    const result = dialog.getByRole("option", { name: /Size simulator/ });
    await expect(result).toBeVisible();
    await input.press("Enter");
    await expect(page).toHaveURL(
      /\/transactions\/\?utm_source=guide#simulator$/,
    );
    await expect(page.locator("#simulator")).toBeInViewport();
  });

  test("marks the active report in the sections menu and closes it explicitly", async ({
    page,
  }) => {
    await page.goto("/transactions/");
    await page.getByRole("button", { name: "Sections", exact: true }).click();
    const menu = page.locator("#sections");
    await expect(
      menu.getByRole("link", { name: "Transactions", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await menu.getByRole("button", { name: "Close sections" }).click();
    await expect(menu).toBeHidden();
  });

  for (const path of ["/demo/", "/transactions/"]) {
    test(`${path} has the shared footer actions on mobile`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const footer = page.locator("footer.site-footer");
      await expect(
        footer.getByRole("link", { name: "Graph JSON" }),
      ).toHaveAttribute("href", "/infrastructure.json");
      await expect(
        footer.getByRole("link", { name: "Back to top" }),
      ).toHaveAttribute("href", "#content");
      await footer.getByRole("link", { name: "Back to top" }).click();
      await expect(page).toHaveURL(new RegExp(`${path}#content$`));
      await expect(page.locator("#content")).toBeInViewport();
    });
  }
});

test("finds Constellation sections without the search feed", async ({
  page,
}) => {
  await page.route("**/search.json", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Search SolPQ" }).click();
  const field = page.getByRole("combobox", { name: "Search SolPQ" });
  await expect(page.getByText("Infrastructure unavailable.")).toBeVisible();
  await field.fill("Constellation scoring");
  await expect(
    page.getByRole("option", { name: /Constellation scoring rules/ }),
  ).toBeVisible();
  await field.press("Enter");
  await expect(page).toHaveURL(/\/constellation\/#scoring$/);
});

test("loads compact infrastructure results without horizontal overflow on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Search SolPQ" }).click();
  const field = page.getByRole("combobox", { name: "Search SolPQ" });
  await field.fill("0759");
  await expect(page.getByRole("option", { name: /SIMD-0759/ })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
});

test("the directory groups pages like the footer and keeps jumps local", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/research/#wire-pressure");
  await expect(
    page.locator('.report-rail a[href="#wire-pressure"]'),
  ).toHaveAttribute("aria-current", "location");
  const trigger = page.getByRole("button", { name: "Sections", exact: true });
  // The rail hydrates separately. Install the competing listener only after
  // the menu can capture the active section.
  await page.locator("#sections[data-section-ready]").evaluate((directory) => {
    directory.addEventListener(
      "beforetoggle",
      () => {
        document
          .querySelector('.report-rail a[href="#wire-pressure"]')
          ?.removeAttribute("aria-current");
        document
          .querySelector('.report-rail a[href="#byte-study"]')
          ?.setAttribute("aria-current", "location");
      },
      { once: true },
    );
  });
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#wire-pressure")).toBeInViewport();
  await expect(
    page.locator('.report-rail a[href="#wire-pressure"]'),
  ).toHaveAttribute("aria-current", "location");
  await trigger.click();
  const directory = page.locator("#sections");
  await expect(directory).toBeVisible();
  for (const name of ["Readiness", "Network", "Build"]) {
    const links = await page
      .locator("footer")
      .getByRole("navigation", { name, exact: true })
      .locator("a")
      .evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    for (const href of links)
      await expect(directory.locator('a[href="' + href + '"]')).toHaveCount(1);
  }
  await expect(directory.locator('[aria-current="location"]')).toHaveAttribute(
    "href",
    "#wire-pressure",
  );
  await expect(
    directory.locator('a[href="/sync/#infrastructure"]'),
  ).toHaveCount(0);
  await directory.getByRole("button", { name: "Close sections" }).click();
  await expect(trigger).toBeFocused();
});
test("quick search supports unordered terms and moves focus to the selected study", async ({
  page,
}) => {
  await page.goto("/research/?from=search");
  await page.getByRole("button", { name: "Search SolPQ" }).click();
  const field = page.getByRole("combobox", { name: "Search SolPQ" });
  await field.fill("compute fees byte");
  await expect(page.getByRole("option", { name: /Fee density/ })).toBeVisible();
  await field.press("Enter");
  await expect(page).toHaveURL(/\/research\/\?from=search#fee-density$/);
  await expect(page.locator("#fee-density")).toBeFocused();
  await expect(page.locator("#fee-density h3")).toBeInViewport();
});
