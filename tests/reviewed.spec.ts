import { test, expect } from "@playwright/test";
import { reviewedBuild, reviewedRetests, readerProbe } from "../lib/reviewed";
import { retestQueue } from "../lib/retest-queue";
import { fingerprint, unchangedRun } from "../lib/sdkHistory";
import { pulse } from "../lib/pulse";
import { follows } from "../app/pulse/watch";

test("reject incomplete, duplicated or mislabeled retest outcomes", () => {
  const r = reviewedRetests[0];
  for (const outcomes of [
    r.outcomes.slice(1),
    [r.outcomes[0], ...r.outcomes.slice(0, -1)],
    r.outcomes.map((x) => ({ ...x, result: "unknown" })),
  ])
    expect(() => reviewedBuild({ ...r, outcomes })).toThrow();
});
test("reviewed builds are grouped by SDK workflow and retain exact lockfile followers", async ({
  request,
}) => {
  const report = await (await request.get("/interop.json")).json();
  expect(report.reviewedRetests).toEqual(reviewedRetests);
  expect(report.readerProbe).toEqual(readerProbe);
  const grouped = Map.groupBy(reviewedRetests, (r) => r.sdk + "/" + r.runId);
  for (const rows of grouped.values()) {
    const [r] = rows;
    const event = pulse.events.find(
      (e) => e.subject === r.sdk && e.related?.href === r.run,
    )!;
    expect(event.category).toBe("interop");
    expect(event.related?.href).toBe(r.run);
    expect(event.retests?.map((row) => row.version)).toEqual(
      rows.map((row) => row.version),
    );
    const downstream = [...new Set(rows.flatMap((row) => row.projects))].sort();
    expect(event.downstream).toEqual(downstream);
    for (const repo of downstream) expect(follows(event, [repo])).toBe(true);
    expect(follows(event, ["unlisted/repo"])).toBe(false);
  }
});
test("SDK retest suppression ignores fixture order but detects changed outcomes", async ({
  request,
}) => {
  const rows = reviewedRetests[0].outcomes;
  expect(fingerprint(rows)).toBe(fingerprint([...rows].reverse()));
  expect(fingerprint(rows)).not.toBe(fingerprint(rows.slice(1)));
  const feed = await (await request.get("/retest-history.json")).json();
  expect(feed.observations.length).toBeGreaterThanOrEqual(
    reviewedRetests.length,
  );
});
test("mobile Pulse leads to exact reader and SDK evidence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  for (const row of [readerProbe, reviewedRetests[0]]) {
    await page.goto("/pulse/?category=interop");
    await expect(
      page.getByRole("button", { name: "Interop", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const stream = page.locator("#pulse-updates");
    await expect(stream.locator('article[data-kind="project"]')).toHaveCount(0);
    if ("runId" in row)
      await stream
        .locator('article[data-kind="interop"] details')
        .filter({ hasText: row.version })
        .first()
        .locator("summary")
        .click();
    const link = !("runId" in row)
      ? stream.locator(
          'article[data-kind="interop"] a[href="' + row.href + '"]',
        )
      : stream
          .locator('article[data-kind="interop"] details')
          .getByRole("link", { name: row.version, exact: true });
    await link.click();
    const target = page.locator('[id="' + row.href.split("#")[1] + '"]');
    await expect(target).toBeInViewport();
    await expect(target.getByText("v2 · 8,192 B")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  }
});

test("the offline replay guide uses the reviewed source and exposes a copyable JSON command", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/interop/#allbridge-reader");
  const reader = page.locator("#allbridge-reader");
  await reader.getByText("Replay offline and export JSON").click();
  await expect(
    reader.getByRole("link", { name: "pinned TypeScript file" }),
  ).toHaveAttribute(
    "href",
    `https://raw.githubusercontent.com/${readerProbe.repo}/${readerProbe.commit}/${readerProbe.path}`,
  );
  await expect(
    reader.getByRole("group", { name: "Offline replay · JSON" }),
  ).toHaveText(
    "node compat/apps/allbridge.mjs --source ./jupiter-service.ts --json",
  );
  await expect(
    reader.getByRole("button", { name: "Copy: Offline replay · JSON" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("a smaller batch changes coverage even when individual results match", () => {
  const group = reviewedRetests.slice(0, 2);
  const older = group.map((r) => ({
    ...r,
    runId: "1",
    testedAt: "2025-01-01T00:00:00Z",
  }));
  expect(unchangedRun(group, older)).toBe(true);
  expect(unchangedRun(group.slice(0, 1), older)).toBe(false);
});
test("archived SDK aliases find the dated batch", async ({ page }) => {
  const e = pulse.events.find((e) => e.retests)!;
  const hash = "update-12345678901234567890";
  const event = {
    ...e,
    commit: "a".repeat(40),
    retests: [{ ...e.retests![0], alias: hash }],
  };
  await page.route("**/pulse-history.json", (route) =>
    route.fulfill({ json: { schemaVersion: 1, events: [event] } }),
  );
  await page.goto("/pulse/?archive=1#" + hash);
  await expect(page.locator("article[data-target=true]")).toContainText(
    e.title,
  );
  await expect(page.locator("article[data-target=true]")).toBeInViewport();
});
