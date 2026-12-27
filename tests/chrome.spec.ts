import pq from "../data/scoreboard.json";
import constellation from "../data/constellation.json";
import { expect, test } from "@playwright/test";
import {
  source,
  vardek,
  vardekReadiness,
  vardekSampleReport,
  vardekX,
  nykX,
  nykTelegram,
} from "../lib/site";

const dash = /[\u2013\u2014]/;

test("home page keeps a quiet private-repo sprint note above the footer", async ({
  page,
}) => {
  await page.goto("/");
  const invite = page.locator("#private-repo-sprint");
  await expect(invite).toBeVisible();
  await expect(invite.getByRole("heading", { level: 2 })).toHaveText(
    "Need a private-repo TxV2 and PQ readiness audit?",
  );
  await expect(invite).toContainText("8 KiB and 12 KiB");
  await expect(invite).toContainText("ML-DSA-44");
  await expect(invite.locator(`a[href="${vardekReadiness}"]`)).toHaveText(
    "Readiness sprint",
  );
  await expect(invite.locator(`a[href="${vardekSampleReport}"]`)).toHaveText(
    "Squads v4 diagnostic",
  );
  await expect(invite.locator(`a[href="${nykTelegram}"]`)).toHaveText(
    "Telegram",
  );
  await expect(invite.locator(`a[href="${vardekX}"]`)).toHaveText(
    "@vardek_xyz",
  );
  expect(await invite.innerText()).not.toMatch(dash);
  const footer = page.locator("footer.site-footer");
  const inviteBox = await invite.boundingBox();
  const footerBox = await footer.boundingBox();
  expect(inviteBox && footerBox && inviteBox.y < footerBox.y).toBeTruthy();
});

for (const path of [
  "/",
  "/constellation/",
  "/transactions/",
  "/repositories/anza-xyz/agave/",
  "/demo/",
  "/404.html",
]) {
  test(`${path} footer links the index, GitHub and Vardek`, async ({
    page,
  }) => {
    await page.goto(path);
    const footer = page.locator("footer.site-footer");
    await expect(
      footer.getByRole("link", { name: "Post-quantum", exact: true }),
    ).toHaveAttribute("href", "/");
    await expect(
      footer.getByRole("link", { name: "Constellation", exact: true }),
    ).toHaveAttribute("href", "/constellation/");
    await expect(
      footer.getByRole("link", { name: "Roadmap", exact: true }),
    ).toHaveAttribute("href", "/roadmap/");
    await expect(
      footer.getByRole("link", { name: "Developers", exact: true }),
    ).toHaveAttribute("href", "/developers/");
    await expect(
      footer.getByRole("link", { name: "GitHub", exact: true }),
    ).toHaveAttribute("href", source);
    await expect(
      footer.getByRole("link", { name: "Vardek", exact: true }),
    ).toHaveAttribute("href", vardek);
    await expect(
      footer.getByRole("link", { name: "@vardek_xyz" }),
    ).toHaveAttribute("href", vardekX);
    await expect(
      footer.getByRole("link", { name: "@nykdotdev" }),
    ).toHaveAttribute("href", nykX);
    expect(await footer.innerText()).not.toMatch(dash);
  });
}

test("desktop report links keep a visible current state", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions/");
  const current = page.locator(
    'header nav[aria-label="Reports"] a[aria-current="page"]',
  );
  await expect(current).toHaveText("Transactions");
  expect(
    await current.evaluate((node) => getComputedStyle(node).borderBottomColor),
  ).not.toBe("rgba(0, 0, 0, 0)");
});

test("mobile sections menu links each report page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Sections" }).click();
  const menu = page.locator("#sections");
  await expect(
    menu.getByRole("link", { name: "Roadmap" }).first(),
  ).toHaveAttribute("href", "/roadmap/");
  await expect(
    menu.getByRole("link", { name: "Transactions" }).first(),
  ).toHaveAttribute("href", "/transactions/");
  await menu.getByRole("link", { name: "Developers" }).first().click();
  await expect(page).toHaveURL("/developers/");
});

test("the product credit and footer follow the active index", async ({
  page,
}) => {
  for (const [path, name, snapshot] of [
    ["/", "SolPQ", pq],
    ["/constellation/", "Constellation", constellation],
  ] as const) {
    await page.goto(path);
    await expect(
      page
        .locator("header")
        .first()
        .getByRole("link", { name: /solpq\.xyz, .* by Vardek/ }),
    ).toHaveAttribute("href", "/");
    await expect(page.locator('meta[name="publisher"]')).toHaveAttribute(
      "content",
      "Vardek",
    );
    const footer = page.locator("footer.site-footer");
    await expect(footer.getByText("SolPQ / A product of Vardek")).toBeVisible();
    for (const width of [320, 360, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(
        page.locator("header").first().getByText("by Vardek"),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    const logo = footer.getByRole("img", { name: "Vardek" });
    await logo.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    const summary = footer.getByRole("link", {
      name: new RegExp(name + " index", "i"),
    });
    await expect(summary).toHaveAttribute("href", path);
    await expect(summary).toContainText(snapshot.audit_date);
    await expect(summary).toContainText(String(snapshot.avg_score));
    await expect(summary).toContainText(String(snapshot.total_repos));
    await expect(
      footer.getByRole("link", { name: "Legal & disclosures" }),
    ).toHaveAttribute("href", vardek + "/legal");
  }
});
