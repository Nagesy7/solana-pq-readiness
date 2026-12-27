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
