import { test, expect } from "@playwright/test";
import { snapComparison, snapReader } from "../lib/snapReader";
import { upgrades } from "../lib/upgrades";

test("the pinned fee path blocks only the matching SDK substitution", async ({
  request,
  page,
}) => {
  const { repo, commit, sdk, variants } = snapReader;
  const before = variants.find((v) => v.id === "locked")!.version;
  const after = variants.find((v) => v.id === "experimental")!.version;
  const report = await (await request.get("/interop.json")).json();
  expect(report.snapReader).toEqual(snapReader);
  expect(
    report.dependencies.find((d: { repo: string }) => d.repo === repo).retest
      .prompt,
  ).toContain(snapReader.href);
  const plan = upgrades.families
    .find((f) => f.sdk === sdk)!
    .plans.find((p) => p.repo === repo)!;
  expect(plan).toMatchObject({
    action: "adapt-reader",
    candidate: null,
    application: "untested",
  });
  expect(plan.comparisons.find((c) => c.version === after)).toMatchObject({
    verdict: "passes-fixtures",
    reader: { blocked: true, versionRejections: 4, total: 4 },
  });
  for (const field of [0, 1, 2, 3, 4]) {
    const args: [string, string, string, string, string] = [
      repo,
      commit,
      sdk,
      before,
      after,
    ];
    args[field] = "unrelated";
    expect(snapComparison(...args)).toBeNull();
  }
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/interop/#upgrade-paths");
  const section = page.locator("#upgrade-paths");
  await section.getByRole("combobox").selectOption(repo);
  await expect(section).toContainText("rejected 4/4 V2 fixtures");
  await expect(
    section.getByRole("link", { name: /pinned version check/ }),
  ).toHaveAttribute("href", snapReader.href);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
