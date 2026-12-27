import { test, expect } from "@playwright/test";
import registry from "../data/sdk-channels.json";
import {
  upgrades,
  compareFixtures,
  orderedChannels,
  orderedFamilies,
} from "../lib/upgrades";
import { reviewedRetests } from "../lib/reviewed";

test("upgrade paths preserve uncertainty and separate reader evidence", async ({
  request,
}) => {
  const response = await request.get("/upgrades.json");
  expect(await response.json()).toEqual(upgrades);
  for (const family of upgrades.families) {
    expect(Object.values(family.adoption).reduce((a, b) => a + b, 0)).toEqual(
      family.plans.length,
    );
    for (const plan of family.plans) {
      expect(plan.application).toEqual("untested");
      if (plan.status !== "single") {
        expect(plan.comparisons).toHaveLength(0);
        expect(plan.candidate).toBeNull();
      }
      if (plan.candidate) {
        const target = family.channels.find(
          (c) => c.version === plan.candidate,
        )!;
        expect(target.v2).toEqual("4/4");
        expect(target.controls).toEqual("3/3");
      }
    }
  }
  const allbridge = upgrades.families
    .flatMap((f) => f.plans)
    .find((p) => p.repo === "allbridge-io/allbridge-core-js-sdk")!;
  expect(allbridge.comparisons.some((c) => c.reader?.blocked)).toBe(true);
  expect(allbridge.candidate).toBeNull();
});
test("a lost control overrides V2 gains", () => {
  const before = reviewedRetests.find(
    (r) => r.controls === "3/3" && r.v2 === "0/4",
  )!;
  const after = {
    ...before,
    outcomes: before.outcomes.map((r) => ({
      ...r,
      result: r.format === "legacy" ? "failed" : "passed",
    })),
  };
  const diff = compareFixtures(before, after);
  expect(diff.verdict).toBe("regression");
  expect(diff.changed.filter((c) => c.change === "gain")).toHaveLength(4);
  expect(() =>
    compareFixtures(before, { ...after, sdk: "unrelated" }),
  ).toThrow();
});
test("compare a single lock and an ambiguous reader on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/interop/#upgrade-paths");
  const section = page.locator("#upgrade-paths");
  const chooser = section.getByRole("combobox");
  await chooser.selectOption("lifinance/sdk");
  await expect(section).toContainText("4 gained");
  await expect(section).toContainText("isolated checkout");
  await chooser.selectOption("solana-foundation/solana-developer-platform");
  await expect(section).toContainText("Identify which locked build");
  await section.getByRole("button", { name: "@solana/web3.js" }).click();
  await chooser.selectOption("allbridge-io/allbridge-core-js-sdk");
  await expect(section).toContainText("isolated reader still failed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await section.getByRole("link", { name: /Open the project/ }).click();
  await expect(page.locator("#retest-plan")).toContainText(
    "allbridge-io/allbridge-core-js-sdk",
  );
});

test("rank stable, PQ and preview tags independently of registry order", () => {
  const tags = {
    canary: "2.0.0-rc",
    experimental: "2.0.0-exp",
    pq: "2.0.0-pq",
    latest: "1.0.0",
  };
  expect(orderedChannels("@solana/kit", tags).map(([tag]) => tag)).toEqual([
    "latest",
    "pq",
    "experimental",
    "canary",
  ]);
  expect(() => orderedChannels("unknown", tags)).toThrow();
  expect(() =>
    orderedChannels("@solana/kit", { ...tags, pq: "1.0.0 && cmd" }),
  ).toThrow();
});

test("collector order cannot change the default upgrade tab", () => {
  const reversed = Object.fromEntries(
    Object.entries(registry.packages).reverse(),
  );
  expect(orderedFamilies(reversed)).toEqual(upgrades.families);
  expect(upgrades.families[0].sdk).toBe("@solana/kit");
});

test("every comparison has a unique retest backlink", async ({ request }) => {
  const report = await (await request.get("/interop.json")).json();
  const plans = upgrades.families.flatMap((f) => f.plans);
  expect(new Set(plans.map((p) => p.upgradeHref)).size).toBe(plans.length);
  for (const d of report.dependencies) {
    const plan = plans.find((p) => p.repo === d.repo);
    expect(d.retest.links.upgrade).toBe(plan?.upgradeHref ?? null);
    if (plan) expect(d.retest.prompt).toContain(plan.upgradeHref);
  }
});
test("upgrade links restore on mobile independently of dependency filters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  const target = upgrades.families
    .flatMap((f) => f.plans)
    .find((p) => p.repo === "MetaMask/internal-snaps")!;
  await page.goto(
    target.upgradeHref.replace("?", "?utm_source=guide&repo=lifinance%2Fsdk&"),
  );
  const pane = page.locator("#upgrade-paths");
  const chooser = pane.getByRole("combobox");
  await expect(chooser).toHaveValue(target.repo);
  await expect(pane.getByText("Comparison permalink")).toHaveAttribute(
    "href",
    target.upgradeHref,
  );
  await pane.getByRole("button", { name: "@solana/web3.js" }).click();
  const params = new URL(page.url()).searchParams;
  expect(params.has("upgradeRepo")).toBe(false);
  expect(params.get("repo")).toBe("lifinance/sdk");
  expect(params.get("utm_source")).toBe("guide");
  await chooser.selectOption("allbridge-io/allbridge-core-js-sdk");
  await page.reload();
  await expect(chooser).toHaveValue("allbridge-io/allbridge-core-js-sdk");
  await page.goBack();
  await page.goBack();
  await expect(chooser).toHaveValue(target.repo);
  await page.goForward();
  await expect(
    pane.getByRole("button", { name: "@solana/web3.js" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(chooser).toHaveValue(target.repo);
  await pane.getByRole("link", { name: /Open the project/ }).click();
  await expect(
    page
      .locator("#retest-plan")
      .getByRole("heading", { name: target.repo, exact: true }),
  ).toBeVisible();
  await page
    .locator("#retest-plan")
    .getByRole("link", { name: /Compare SDK upgrades/ })
    .click();
  await expect(chooser).toHaveValue(target.repo);
  await page.goto("/interop/?upgradeSdk=bogus&upgradeRepo=bogus#upgrade-paths");
  await expect(pane.getByRole("status")).toContainText("unavailable");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("default project links stay inactive while scripts are delayed", async ({
  page,
}) => {
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/interop/?repo=MetaMask%2Finternal-snaps#retest-plan");
  for (const selector of ["#retest-plan", "#upgrade-paths"]) {
    const pane = page.locator(selector);
    const link = pane
      .locator("a")
      .filter({ hasText: /Compare SDK upgrades|Open the project/ });
    await expect(link).toHaveCount(1);
    expect(await link.evaluate((el) => Boolean(el.closest("[inert]")))).toBe(
      true,
    );
    await link.evaluate((el) => el.focus());
    await expect(link).not.toBeFocused();
  }
});
