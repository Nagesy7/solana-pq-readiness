import { expect, test } from "@playwright/test";

type Repo = {
  repo: string;
  grade: string;
  source_only?: boolean;
  no_reader?: boolean;
  runtime_status?: string;
  library_test?: { passed?: number };
};

const runtimeState = (repo: Repo) => {
  if (repo.no_reader) return "NO_READER";
  if (repo.library_test?.passed === 0) return "LIBRARY";
  return repo.runtime_status ?? "UNTESTED";
};

test.describe("SolPQ sync progress", () => {
  test("publishes progress counts that agree with the repository and interop feeds", async ({
    request,
  }) => {
    const [syncResponse, dataResponse, interopResponse] = await Promise.all([
      request.get("/sync.json"),
      request.get("/data.json"),
      request.get("/interop.json"),
    ]);
    expect(syncResponse.ok()).toBeTruthy();
    expect(dataResponse.ok()).toBeTruthy();
    expect(interopResponse.ok()).toBeTruthy();
    const sync = await syncResponse.json();
    const data = await dataResponse.json();
    const interop = await interopResponse.json();
    const repos = data.repos as Repo[];
    const transaction = repos.filter((repo) => !repo.source_only);
    const sourceOnly = repos.filter((repo) => repo.source_only);
    const states = new Map<string, number>();
    for (const repo of transaction)
      states.set(runtimeState(repo), (states.get(runtimeState(repo)) ?? 0) + 1);
    const directTests = transaction.filter((repo) =>
      ["PASSED", "FAILED", "PARTIAL"].includes(runtimeState(repo)),
    ).length;
    const queue = interop.retestQueue as Array<{
      projects: Array<{ repo: string }>;
      review?: { v2?: string } | null;
    }>;
    const projects = new Set(
      queue.flatMap((release) => release.projects.map((p) => p.repo)),
    );
    expect(sync.progress.transactionProjects).toBe(transaction.length);
    expect(sync.progress.sourceOnly).toBe(sourceOnly.length);
    expect(sync.progress.scoredReaders).toBe(
      repos.filter((r) => r.grade !== "SOURCE").length,
    );
    expect(sync.progress.directTests).toBe(directTests);
    expect(sync.progress.lockedVersions).toEqual({
      href: "/interop/#retest-queue",
      total: queue.length,
      reviewed: queue.filter((release) => release.review).length,
      allV2Passed: queue.filter((release) => release.review?.v2 === "4/4")
        .length,
      projects: projects.size,
    });
    for (const [status, count] of states) {
      const cohort = sync.progress.cohorts.find(
        (item: { status: string }) => item.status === status,
      );
      expect(cohort).toMatchObject({
        status,
        count,
        href: "/?track=runtime&runtime=" + status + "#repositories",
      });
    }
  });

  test("links the progress cohorts to exact dashboard filters on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/sync/#pq-progress");
    const progress = page.locator("#pq-progress");
    await expect(progress).toBeVisible();
    const library = progress.locator(
      'a[href="/?track=runtime&runtime=LIBRARY#repositories"]',
    );
    await expect(library).toBeVisible();
    const count = Number(await library.locator("strong").innerText());
    await library.click();
    await expect(page.locator("#rows .row")).toHaveCount(count);
    await expect(page.locator("#repositories")).toBeInViewport();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
  });

  test("keeps homepage metadata honest about direct runtime evidence", async ({
    page,
  }) => {
    await page.goto("/");
    const description = await page
      .locator('meta[name="description"]')
      .getAttribute("content");
    expect(description).toBeTruthy();
    expect(description).not.toContain("tested readers");
    expect(description).toContain("directly tested");
  });
});
test("separates proposal merges from Edgenet activation", async ({ page }) => {
  await page.goto("/interop/#validators");
  const section = page.locator("#validators");
  const proposal = section.locator("article").filter({ hasText: "SIMD-0772" });
  await expect(
    proposal.getByRole("link", { name: /Proposal PR merged/ }),
  ).toHaveAttribute("href", /pull\/772$/);
  await expect(section).toContainText("Running parser version unconfirmed");
  await proposal.getByText("SIMD-0772").click();
  await expect(page.locator("#protocol-map [aria-pressed=true]")).toContainText(
    "0772",
  );
});
