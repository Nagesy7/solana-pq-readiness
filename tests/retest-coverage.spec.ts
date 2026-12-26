import { expect, test } from "@playwright/test";
import { reviewedRetests } from "../lib/reviewed";
import { retestQueue } from "../lib/retest-queue";

type Review = {
  href: string;
  run: string;
  v2: string;
  controls: string;
  testedAt: string;
};

test.describe("interop retest coverage", () => {
  test("publishes exact SDK coverage and the next release to retest", async ({
    request,
  }) => {
    const report = await (await request.get("/interop.json")).json();
    const expected = new Map(
      reviewedRetests.map((row) => [
        row.sdk + "@" + row.version,
        {
          href: row.href,
          run: row.run,
          v2: row.v2,
          controls: row.controls,
          notes: row.notes,
          testedAt: row.testedAt,
        },
      ]),
    );
    const reviewed = report.retestQueue.flatMap(
      (row: { sdk: string; version: string; review?: Review }) => {
        const key = row.sdk + "@" + row.version;
        const review = expected.get(key);
        expect(row.review ?? null).toEqual(review ?? null);
        return review ? [key] : [];
      },
    );
    const remaining = report.retestQueue.filter(
      (row: { sdk: string; version: string }) =>
        !expected.has(row.sdk + "@" + row.version),
    );
    expect(report.retestCoverage).toEqual({
      command:
        "python3 scripts/interop_retest.py --locked --fail-on-regression --output interop-retest.json",
      total: retestQueue.length,
      reviewed: reviewed.length,
      remaining: remaining.length,
      next: remaining[0]?.href ?? null,
    });
  });

  test("keeps each project release map exact and links reviewed evidence", async ({
    request,
  }) => {
    const report = await (await request.get("/interop.json")).json();
    for (const dependency of report.dependencies) {
      const expected = retestQueue
        .filter((release) =>
          release.projects.some(
            (project: { repo: string }) => project.repo === dependency.repo,
          ),
        )
        .map((release) => {
          const review = reviewedRetests.find(
            (row) => row.sdk === release.sdk && row.version === release.version,
          );
          return {
            sdk: release.sdk,
            version: release.version,
            href: release.href,
            review: review
              ? {
                  href: review.href,
                  run: review.run,
                  v2: review.v2,
                  controls: review.controls,
                  notes: review.notes,
                  testedAt: review.testedAt,
                }
              : null,
          };
        });
      expect(dependency.retest.releases).toEqual(expected);
    }
  });

  test("opens the next release and returns from a reviewed application plan on mobile", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 320, height: 820 });
    const report = await (await request.get("/interop.json")).json();
    const next = report.retestCoverage.next;

    await page.goto("/interop/#retest-queue");
    const queue = page.locator("#retest-queue");
    await queue.getByText("Retest all locked versions").click();
    await expect(
      queue.getByRole("group", { name: "Retest locked SDKs" }),
    ).toHaveText(report.retestCoverage.command);
    if (next) {
      await queue.locator('a[href="' + next + '"]').click();
      await expect(
        page.locator('[id="' + next.split("#")[1] + '"]'),
      ).toBeInViewport();
    } else {
      await expect(
        queue.getByText("Next unreviewed version", { exact: false }),
      ).toHaveCount(0);
    }

    const dependency = report.dependencies.find(
      (row: { retest: { releases: { review: Review | null }[] } }) =>
        row.retest.releases.some((release) => release.review),
    );
    expect(dependency).toBeTruthy();
    const release = dependency.retest.releases.find(
      (item: { review: Review | null }) => item.review,
    );
    await page.goto(dependency.retest.links.evidence);
    const plan = page.locator("#retest-plan");
    await expect(plan).toBeInViewport();
    const evidence = plan.locator('a[href="' + release.review.href + '"]');
    await expect(evidence).toContainText(release.sdk + "@" + release.version);
    await plan.getByText("Review and copy the agent prompt").click();
    await expect(
      plan.getByRole("group", { name: "Retest prompt" }),
    ).toContainText("https://solpq.xyz" + release.review.href);
    await evidence.click();
    await expect(
      page.locator('[id="' + release.review.href.split("#")[1] + '"]'),
    ).toBeInViewport();
  });
});

test("the project prompt and release explain any pin or baseline difference", async ({
  request,
  page,
}) => {
  const report = await (await request.get("/interop.json")).json();
  for (const release of reviewedRetests.filter((r) => r.notes.length)) {
    const matches = report.dependencies.filter((row: { repo: string }) =>
      release.projects.includes(row.repo),
    );
    await page.goto(release.href);
    const evidence = page.locator('[id="' + release.id + '"]');
    await expect(evidence).toBeInViewport();
    for (const note of release.notes) {
      await expect(evidence).toContainText(note);
      for (const row of matches) expect(row.retest.prompt).toContain(note);
    }
  }
});
