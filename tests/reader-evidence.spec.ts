import { test, expect } from "@playwright/test";
import { readerCheck } from "../lib/readerEvidence";
import squads from "../data/squads-reader.json";
import rpc from "../data/edgenet-version-ceiling.json";
import { upgrades } from "../lib/upgrades";

test("the Kit reader evidence matches the pinned project without changing web3.js results", async ({
  request,
}) => {
  const report = await (await request.get("/interop.json")).json();
  expect(report.squadsReader).toMatchObject(squads);
  expect(report.rpcEvidence).toEqual(rpc);
  const plan = upgrades.families
    .find((f) => f.sdk === "@solana/web3.js")!
    .plans.find((p) => p.repo === squads.repo)!;
  expect(plan.separateReader).toMatchObject({
    sdk: "@solana/kit",
    maxSupportedTransactionVersion: 1,
  });
  expect(plan.application).toBe("untested");
  expect(plan.comparisons.every((c) => c.reader === null)).toBe(true);
  expect(readerCheck({ ...plan, commit: "0".repeat(40) })).toBeNull();
  expect(readerCheck({ ...plan, repo: "other/project" })).toBeNull();
  const row = report.dependencies.find(
    (d: { repo: string }) => d.repo === plan.repo,
  );
  expect(row.retest.prompt).toContain(plan.separateReader!.href);
});
test("follow a Squads upgrade to fixture outcomes, RPC commands and the retest plan", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/interop/#upgrade-paths");
  const picker = page.locator("#upgrade-paths");
  await picker.getByRole("button", { name: "@solana/web3.js" }).click();
  await picker.getByRole("combobox").selectOption(squads.repo);
  await picker.getByRole("link", { name: /Inspect the Kit reader/ }).click();
  const section = page.locator("#squads-reader");
  await expect(section).toBeInViewport();
  await expect(section.locator("b:visible")).toHaveText(["0/4", "0/4", "4/4"]);
  await section.getByText("Inspect each saved transaction").click();
  await expect(section).toContainText("8,192 B");
  await expect(section).toContainText("5 static accounts");
  await section.getByText("Reproduce both checks").click();
  await expect(
    section.getByRole("group", { name: "Edgenet version comparison" }),
  ).toContainText("--compare-versions");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await section.getByRole("link", { name: /Squads retest plan/ }).click();
  await expect(page.locator("#retest-plan")).toContainText(squads.repo);
});
