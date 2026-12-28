import { expect, test } from "@playwright/test";
import snapshot from "../data/scoreboard.json";
import constellation from "../data/constellation.json";
import { lookup, repositorySlug } from "../lib/repository";
import { readiness } from "../lib/readiness";
import { reportBrief } from "../lib/reportBrief";
import { projectLocks, retestQueue } from "../lib/retest-queue";

const explorer = "solana-foundation/explorer";
const tree = "https://github.com/" + explorer + "/tree/sample-branch";
const passed = "/?track=runtime&runtime=PASSED#repositories";
const cases = [
  ["/", "pq-map", snapshot.repos.length],
  ["/constellation/", "constellation-map", constellation.repos.length],
] as const;
test("safe repository roots and public package owners", () => {
  for (const path of [
    "",
    ".git",
    "/",
    "/tree/main",
    "/blob/main/src/file.ts#L11",
  ])
    expect(repositorySlug("https://github.com/" + explorer + path)).toBe(
      explorer,
    );
  for (const bad of [
    "http://github.com/a/b",
    "https://other.invalid/a/b",
    "https://github.com@other.invalid/a/b",
    "https://github.com/a/b/issues",
    "https://github.com/a/b/blob/main",
    "https://github.com/../repo",
    "https://github.com/a/b%20c",
  ])
    expect(repositorySlug(bad)).toBe("");
  expect(lookup("@solana/kit").slug).toBe("anza-xyz/kit");
});
test("reports cover each scored reader, including indirect builds and the retained source", () => {
  for (const repo of snapshot.repos) {
    const brief = reportBrief(repo);
    const r = readiness.readers.rows.find((row) => row.repo === repo.repo);
    expect(brief.row).toBe(r);
    if (repo.source_note) expect(brief.status).toContain("Last verified");
    if (repo.source_only) expect(brief.provenance).toContain("Static checks");
    if (r?.testedAt) expect(brief.detail).toContain(r.testedAt.slice(0, 10));
    if (r?.testedSha)
      expect(brief.detail).toContain(
        r.testedRepo + "@" + r.testedSha.slice(0, 8),
      );
    if (r?.kind === "indirect") expect(brief.action).not.toContain("failed V2");
  }
});
test("lookup precedes map and the list precedes evidence at mobile widths", async ({
  page,
}) => {
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.goto("/");
    const field = page.locator("#repository-search");
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#pq-map")).toBeHidden();
    await page.getByRole("checkbox", { name: /Repository map/ }).check();
    await expect(page.locator("#pq-map")).toBeVisible();
    const ids = [
      "repository-search",
      "pq-map",
      "kpi-strip",
      "repositories",
      "network",
      "software",
      "journeys",
      "adoption",
      "scoring",
    ];
    const matched = page.locator(ids.map((id) => "#" + id).join(","));
    expect(
      await matched.evaluateAll((nodes) => nodes.map((node) => node.id)),
    ).toEqual(ids);
    const y = await matched.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().top),
    );
    expect(y).toEqual([...y].sort((a, b) => a - b));
  }
});
test("global, table and launcher agree on URL scope and Kit release evidence", async ({
  page,
}) => {
  await page.goto("/");
  const field = page.locator("#repository-search");
  const table = page.locator("#search-input");
  for (const input of [field, table]) {
    await input.fill(tree);
    await expect(
      page.locator(input === field ? "#start-status" : "#repositories"),
    ).toContainText("Repository root only");
    await expect(
      page.locator(input === field ? "#start" : "#rows"),
    ).toContainText(explorer);
    await input.fill("@solana/kit");
    await expect(
      page.locator(input === field ? "#start" : "#rows"),
    ).toContainText("anza-xyz/kit");
    await input.fill("https://example.com/a/b");
    await expect(
      page.locator(input === field ? "#start-status" : "#repositories"),
    ).toContainText("https://github.com");
    await input.fill("@missing/unknown");
    await expect(
      page.locator(input === field ? "#start-status" : "#repositories"),
    ).toContainText(/package/i);
  }
  await page.getByRole("button", { name: "Search SolPQ" }).click();
  const search = page.locator("#solpq-quick-search");
  await search.fill("@solana/kit");
  await expect(page.locator("#quick-option-0")).toContainText("anza-xyz/kit");
  await expect(page.locator("#quick-list")).toContainText("preview");
  await search.fill(tree);
  await expect(page.locator("#quick-option-0")).toContainText(explorer);
  await search.press("Enter");
  await expect(page).toHaveURL("/repositories/" + explorer + "/");
  await page
    .getByRole("link", { name: "Check a local branch", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(
    "/developers/?repo=" + encodeURIComponent(explorer) + "#local-check",
  );
  await page.getByRole("link", { name: "Open the decision dashboard" }).click();
  await expect(page).toHaveURL("/#decision");
  await expect(page.locator("#decision h2").first()).toBeInViewport();
});
test("private queries are excluded from results, requests and default share links", async ({
  page,
}) => {
  const secret = "unlisted-example/offline-check";
  const urls: string[] = [];
  page.on("request", (r) => urls.push(decodeURIComponent(r.url())));
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await page.goto(passed);
  const input = page.locator("#search-input");
  await input.fill("anza-xyz/kit");
  await expect(page.locator(".empty-state")).toContainText("active filters");
  await input.fill(secret);
  await expect(page.locator(".empty-state")).toContainText("Unlisted");
  await page.getByRole("button", { name: "Copy results link" }).click();
  expect(
    decodeURIComponent(
      await page.getByLabel("Results link", { exact: true }).inputValue(),
    ),
  ).not.toContain(secret);
  expect(decodeURIComponent(page.url())).not.toContain(secret);
  expect(
    await page.evaluate(() => JSON.stringify([sessionStorage, localStorage])),
  ).not.toContain(secret);
  await page.locator(".empty-state a").click();
  await expect(page.locator("#local-check")).toContainText(secret);
  expect(urls.join(" ")).not.toContain(secret);
  await page.goto("/developers/?custom=1#local-check");
  await expect(page.locator("#local-check")).not.toContainText(
    "anza-xyz/agave",
  );
});
for (const [path, id, total] of cases) {
  test(
    path + " full static index remains usable without scripts",
    async ({ browser, baseURL }) => {
      const p = await browser.newPage({
        javaScriptEnabled: false,
        baseURL,
        viewport: { width: 320, height: 640 },
      });
      await p.goto(
        path === "/"
          ? passed
          : path + "?signal=routing&coverage=PASS#repositories",
      );
      await expect(p.locator("#repositories")).toContainText("unfiltered");
      await expect(p.locator("#rows .report-link:visible")).toHaveCount(total);
      await p.locator("#rows .report-link").last().click();
      await expect(p.locator("main h1")).toBeVisible();
      await p.close();
    },
  );
  test(
    path + " all legend modes filter the shared list and reset",
    async ({ page }) => {
      await page.goto(path + "#" + id);
      const map = page.locator("#" + id);
      const mode = map.getByLabel("Color by");
      const keys = await mode
        .locator("option")
        .evaluateAll((nodes) =>
          nodes.map((n) => (n as HTMLOptionElement).value),
        );
      for (const key of keys) {
        await mode.selectOption(key);
        const button = map.locator("dl button:enabled").first();
        const count = Number(
          await button.locator("../..").locator("dd").textContent(),
        );
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#rows .row")).toHaveCount(count);
        await expect(map.locator("[data-repo]")).toHaveCount(total);
        await map.getByRole("button", { name: "Reset filters" }).click();
        await expect(page.locator("#rows .row")).toHaveCount(total);
      }
      const slider = map.getByRole("slider");
      await slider.press("Home");
      await slider.press("PageDown");
      await expect(slider).toHaveAttribute("aria-valuenow", "26");
      const rows = page.locator("#rows .row");
      await rows.first().press("ArrowDown");
      await expect(rows.nth(1)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.locator("#rows .report-link").nth(1)).toBeFocused();
      await expect(page.locator("#rows .row[tabindex='0']")).toHaveCount(1);
    },
  );
}
test("a delayed deep link identifies fallback, restores filtered track and supports Forward", async ({
  page,
}) => {
  let resume!: () => void;
  const wait = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/_next/static/**/*.js", async (r) => {
    await wait;
    await r.continue();
  });
  try {
    await page.goto(passed, { waitUntil: "commit" });
    await expect(page.locator("#repositories")).toContainText("unfiltered");
    await expect(page.locator("#rows .report-link")).toHaveCount(
      snapshot.repos.length,
    );
  } finally {
    resume();
  }
  const link = page.locator('#rows a[href="/repositories/' + explorer + '/"]');
  await expect(page.locator("#rows .row")).toHaveCount(
    snapshot.runtime_counts.PASSED,
  );
  await link.click();
  const crumb = page.locator(".report-track-link");
  await expect(crumb).toHaveAttribute("href", /runtime=PASSED/);
  const index = new URL(passed, page.url());
  await crumb.click();
  // Wait for the index document. Hydration still has to restore the fragment.
  await page.waitForURL(
    (url) => url.origin === index.origin && url.pathname === index.pathname,
    { waitUntil: "domcontentloaded" },
  );
  await expect(page).toHaveURL(passed);
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.goBack();
  await expect(page.locator("#report-title")).toBeVisible();
  await page.goForward();
  await expect(link).toBeInViewport();
  await expect(link).toBeFocused();
  await expect(page.locator("#rows .row")).toHaveCount(
    snapshot.runtime_counts.PASSED,
  );
});
test("Constellation retains signal, coverage and sort, and explains empty routing views", async ({
  page,
}) => {
  const path =
    "/constellation/?check=fee_efficiency&signal=fee_efficiency&coverage=PASS&sort=name#repositories";
  await page.goto(path);
  const first = page.locator("#rows .report-link").first();
  await expect(page.locator("#sort")).toHaveValue("name");
  await first.click();
  await expect(page.locator("#constellation")).toBeInViewport();
  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(page).toHaveURL(path);
  await expect(first).toBeFocused();
  await page.goto(
    "/constellation/?check=routing&signal=routing&coverage=PASS#repositories",
  );
  await expect(page.locator(".empty-state")).toBeVisible();
  await page.goto("/repositories/" + explorer + "/#constellation");
  await expect(page.locator(".report-breadcrumb a").first()).toHaveAttribute(
    "href",
    "/constellation/#repositories",
  );
});
test("retest memberships and revisions are independently counted", async ({
  page,
}) => {
  await page.goto("/interop/#retest-queue");
  const pairs = retestQueue.flatMap((entry) => entry.projects);
  const distinct = new Set(
    projectLocks
      .filter((lock) => lock.releases.length)
      .map((lock) => lock.repo + "@" + lock.commit),
  );
  await expect(page.locator("#retest-queue")).toContainText(
    pairs.length +
      " project and version pairs cover " +
      distinct.size +
      " distinct repository revisions",
  );
});

for (const [path, endpoint, pending, failed] of [
  [
    "/pulse/",
    "https://status.solana.com/api/v2/summary.json",
    "Checking network…",
    "Status unavailable",
  ],
  [
    "/",
    "https://ratum.xyz/index.json",
    "Loading live ratum.xyz/index.json",
    "Live feed unavailable",
  ],
]) {
  test(
    path + " static content survives a live panel timeout",
    async ({ page }) => {
      await page.clock.install();
      await page.addInitScript((target) => {
        const fetch = window.fetch;
        window.fetch = (url, init) =>
          String(url) === target
            ? new Promise((_, reject) => {
                document.documentElement.dataset.panelPending = "true";
                init?.signal?.addEventListener("abort", () =>
                  reject(new DOMException("Timeout", "AbortError")),
                );
              })
            : fetch(url, init);
      }, endpoint);
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute(
        "data-panel-pending",
        "true",
      );
      await expect(
        page.getByText(pending, { exact: false }).first(),
      ).toBeVisible();
      await page.clock.fastForward(8500);
      await expect(
        page.getByText(failed, { exact: true }).first(),
      ).toBeVisible();
      await expect(page.locator("main h1")).toBeVisible();
    },
  );
}

test("explicit PQ result return and browser history keep the selected public row", async ({
  page,
}) => {
  await page.goto(passed);
  const link = page.locator('#rows a[href="/repositories/' + explorer + '/"]');
  await expect(page.locator("#rows .row")).toHaveCount(
    snapshot.runtime_counts.PASSED,
  );
  await link.press("Enter");
  const back = page.getByRole("link", { name: "Back to results" });
  await back.click();
  await expect(link).toBeFocused();
  await page.goForward();
  await expect(back).toBeVisible();
  await page.goBack();
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await expect(page).toHaveURL(passed);
});

test("desktop tab order reaches the index immediately after the metrics", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#search-input")).toBeEnabled();
  await page.locator("#kpi-strip a").last().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#decision a").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.locator('#decision a[href="#network"]').first(),
  ).toBeFocused();
});

test("mobile filters never cover the action to reveal the rest of the list", async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const more = page.locator(".show-all");
    await expect(more).toBeVisible();
    await page
      .locator("#network > .replay-table-wrap")
      .evaluate((node) => node.scrollIntoView({ block: "center" }));
    await expect
      .poll(async () => {
        const filter = await page.locator(".head-label a").boundingBox();
        const last = await more.boundingBox();
        return !!filter && !!last && filter.y + filter.height <= last.y;
      })
      .toBe(true);
  }
});

test("desktop Tab and Shift+Tab traverse the Ratum links and retry from Skip to content", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === baseURL
      ? route.continue()
      : route.abort(),
  );
  await page.goto("/");
  const section = page.locator("#mainnet-elf-layer");
  const retry = section.getByRole("button", { name: "Retry live feed" });
  await expect(page.locator("#search-input")).toBeEnabled();
  await expect(retry).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#content")).toBeFocused();
  const workflow = page.locator(
    '#add-to-your-repo a[href="/developers/#ci-check"]',
  );
  // Reach the boundary in document order. Focusing a child directly hides
  // Chromium skipping an entire grid item during sequential navigation.
  for (let step = 0; step < 150; step++) {
    await page.keyboard.press("Tab");
    if (await workflow.evaluate((link) => document.activeElement === link))
      break;
  }
  await expect(workflow).toBeFocused();
  const order = [
    workflow,
    page.locator('#add-to-your-repo a[href="/developers/#raise-your-score"]'),
    ...[
      "Ratum",
      "@JoeStrangeQ",
      "Open ratum.xyz",
      "index.json",
      "ratum.xyz/index.json",
      "ratum.xyz",
    ].map((name) => section.getByRole("link", { name, exact: true })),
    retry,
    page.getByRole("link", { name: "Squads v4 diagnostic" }),
  ];
  for (const control of order.slice(1)) {
    await page.keyboard.press("Tab");
    await expect(control).toBeFocused();
  }
  for (const control of order.reverse().slice(1)) {
    await page.keyboard.press("Shift+Tab");
    await expect(control).toBeFocused();
  }
});
