import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import snapshot from "../data/scoreboard.json";
import { lookup } from "../lib/repository";
import { reportBrief } from "../lib/reportBrief";
import { reportPath } from "../lib/site";

const parsers = [
  ["FireBAM", "jito-foundation/firebam"],
  ["Harmonic Firedancer", "harmonic/samba"],
  ["Firedancer", "firedancer-io/firedancer"],
  ["Ledger Solana app", "LedgerHQ/app-solana"],
];
const packages = [
  ...parsers,
  ["@solana/kit", "anza-xyz/kit"],
  ["agave-transaction-view", "anza-xyz/agave-sdk"],
];

test("exact packages select their own project on every lookup surface", async ({
  page,
}) => {
  for (const [name, repo] of packages) {
    expect(lookup(" " + name.toUpperCase() + " ").slug).toBe(repo);
  }
  await page.goto("/");
  await expect(page.locator("#search-input")).toBeEnabled();
  for (const [name, repo] of packages) {
    await page.locator("#repository-search").fill(name);
    await expect(page.locator("#start")).toContainText(repo);
    await expect(
      page.locator('#start a[href="' + reportPath(repo) + '"]').first(),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Search SolPQ" }).click();
  const search = page.locator("#solpq-quick-search");
  for (const [name, repo] of packages) {
    await search.fill(name);
    await expect(page.locator("#quick-option-0")).toContainText(repo);
  }
  await search.press("Escape");
  for (const path of ["/", "/constellation/"]) {
    await page.goto(path);
    for (const [name, repo] of packages) {
      await page.locator("#search-input").fill(name);
      const report = page.locator("#rows .report-link");
      await expect(report).toHaveCount(1);
      await expect(report).toHaveAttribute(
        "href",
        reportPath(repo) + (path === "/" ? "" : "#constellation"),
      );
    }
  }
});

test("Developers restores canonical package identity on reload without publishing custom input", async ({
  page,
}) => {
  await page.goto("/developers/?custom=1#local-check");
  const local = page.locator("#local-check");
  const field = local.getByRole("textbox", { name: /Owner\/repository/i });
  for (const [name, repo] of packages) {
    await field.fill(name);
    await expect(local).toContainText("--repo " + repo);
    await page.reload();
    await expect(field).toHaveValue(repo);
    await expect(local).toContainText("--repo " + repo);
    expect(new URL(page.url()).search).toBe("?custom=1");
  }
  await page.goto("/developers/?repo=%40solana%2Fkit#local-check");
  await expect(
    local.getByRole("combobox", { name: "Repository", exact: true }),
  ).toHaveValue("anza-xyz/kit");
  await expect(page).toHaveURL("/developers/?repo=anza-xyz%2Fkit#local-check");
});

test("C parser reports, metadata and copies distinguish tested source from the scan", async ({
  page,
}) => {
  const probe = readFileSync("compat/c/probe.py", "utf8");
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  for (const [name, repo] of parsers) {
    const row = snapshot.repos.find((r) => r.repo === repo)!;
    const pin = probe.split('("' + repo + '", "')[1].split('"')[0];
    expect(pin).toMatch(/^[a-f0-9]{40}$/);
    const brief = reportBrief(row);
    expect(brief.channel).toBe("source");
    expect(() =>
      reportBrief({
        ...row,
        runtime_evidence: { ...row.runtime_evidence!, version: "other" },
      }),
    ).toThrow(/No matching C parser source/);
    expect(brief.testedSha).toBe(pin);
    expect(brief.detail).toContain(name + " " + row.runtime_evidence!.version);
    const tested = repo + "@" + pin.slice(0, 8);
    const url = "https://github.com/" + repo + "/tree/" + pin;
    await page.goto(reportPath(repo));
    await expect(
      page.locator('section[aria-labelledby="report-title"]'),
    ).toContainText(tested);
    for (const selector of [
      'meta[name="description"]',
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
    ]) {
      const text = await page.locator(selector).getAttribute("content");
      expect(text).toContain("source build");
      expect(text).toContain(tested);
      expect(text).toContain(row.short_sha);
      expect(text).not.toContain("stable");
    }
    await expect(
      page.locator('#pq-evidence a[href="' + url + '"]'),
    ).toContainText(tested);
    await page
      .getByRole("button", { name: "Copy evidence", exact: true })
      .click();
    const evidence = page.getByLabel("Select and copy the evidence");
    await expect(evidence).toBeVisible();
    const copy = await evidence.inputValue();
    expect(copy).toContain(url);
    expect(copy).toContain(row.head_sha);
    expect(copy).toContain("source build");
    expect(copy).not.toContain(" · stable · ");
  }
});

test("Pulse dates describe the matching feed, All and archive independently of the comparison", async ({
  page,
  request,
}) => {
  type Item = { at: string; category: string };
  const events: Item[] = (await (await request.get("/pulse.json")).json())
    .events;
  const archive: Item[] = (
    await (await request.get("/pulse-history.json")).json()
  ).events;
  await page.goto("/pulse/");
  await expect(page.locator("#pulse-changes")).not.toContainText(
    "Changes since",
  );
  const range = async (rows: Item[], total: number, label: string) => {
    const dates = rows.map((e) => e.at.slice(0, 10)).sort();
    await expect(
      page.getByRole("status").filter({ hasText: "updates · UTC" }),
    ).toContainText(
      rows.length +
        " of " +
        total +
        " updates · UTC · " +
        label +
        " · " +
        dates[0] +
        " to " +
        dates.at(-1),
    );
  };
  await range(
    events.filter((e) => e.category !== "project"),
    events.length,
    "Feed",
  );
  await page.getByRole("button", { name: "All", exact: true }).click();
  await range(events, events.length, "Feed");
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await range(archive, archive.length, "Archive");
});

test.describe("touch during delayed map loading", () => {
  test.use({ hasTouch: true });
  for (const width of [320, 375, 390]) {
    test(
      "the same tile remains under the finger at " + width + "px",
      async ({ page }) => {
        await page.setViewportSize({ width, height: 812 });
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        await page.route("**/_next/static/**/*.js*", async (route) => {
          await gate;
          await route.continue();
        });
        const map = page.locator("#pq-map");
        const tile = map
          .locator("[data-repo]")
          .nth(Math.floor(snapshot.repos.length / 2));
        const position = async () => {
          try {
            await page.goto("/#pq-map", { waitUntil: "commit" });
            await page.locator("footer").waitFor();
            await page.evaluate(() => document.fonts.ready);
            await expect(page.locator("#search-input")).toBeDisabled();
            await expect(
              page.locator("main > .hero:first-of-type h1#repository-index"),
            ).toBeVisible();
            await tile.scrollIntoViewIfNeeded();
            const box = (await tile.boundingBox())!;
            return {
              x: box.x + box.width / 2,
              y: box.y + box.height / 2,
              repo: (await tile.getAttribute("data-repo"))!,
            };
          } finally {
            release();
          }
        };
        const { x, y, repo } = await position();
        await expect(page.locator("#search-input")).toBeEnabled();
        await page.waitForLoadState("load");
        expect(
          await page.evaluate(
            ({ x, y }) =>
              document.elementFromPoint(x, y)?.getAttribute("data-repo"),
            { x, y },
          ),
        ).toBe(repo);
        await page.touchscreen.tap(x, y);
        await expect(map.getByRole("link")).toHaveAttribute(
          "href",
          reportPath(repo),
        );
        await map.getByRole("button", { name: "Next repository" }).tap();
        await expect(map.getByRole("slider")).toHaveAttribute(
          "aria-valuenow",
          String(Math.floor(snapshot.repos.length / 2) + 2),
        );
      },
    );
  }
});
