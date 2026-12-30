import { readerPins } from "./readerPins";
import { expect, test } from "@playwright/test";
import audit from "../data/scoreboard.json";

const runtimeRepo = audit.repos.find((repo) => repo.repo === "anza-xyz/kit")!;
const sourceRepo = audit.repos.find((repo) => repo.source_only)!;
const completeRepo = audit.repos.find(
  (repo) => repo.score === (repo.max_score ?? 100),
)!;

test.describe("repository report handoff", () => {
  test("copies a compact evidence brief without carrying URL parameters", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let copied = "";
      Object.defineProperty(window, "__solpqCopied", {
        configurable: true,
        get: () => copied,
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: async (value: string) => (copied = value) },
      });
    });
    await page.goto(`/repositories/${runtimeRepo.repo}/?utm_source=review`);

    await page.getByRole("button", { name: "Copy evidence" }).click();
    await expect(
      page.getByRole("button", { name: "Evidence copied" }),
    ).toBeVisible();

    const brief = await page.evaluate(
      () => (window as Window & { __solpqCopied?: string }).__solpqCopied,
    );
    expect(brief).toContain(`SolPQ · ${runtimeRepo.repo}`);
    expect(brief).toContain(
      `${runtimeRepo.score}/${runtimeRepo.max_score ?? 100}`,
    );
    expect(brief).toContain(runtimeRepo.head_sha);
    expect(brief).toContain("https://solpq.xyz/evidence/");
    expect(brief).not.toContain("utm_source");
    expect(brief).not.toContain("?");
  });

  test("offers selectable text when clipboard access is unavailable", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw new Error("denied");
          },
        },
      });
    });
    await page.goto(`/repositories/${runtimeRepo.repo}/`);
    await page.getByRole("button", { name: "Copy evidence" }).click();

    await expect(
      page.getByRole("button", { name: "Close summary" }),
    ).toBeVisible();
    const textarea = page.getByLabel("Select and copy the evidence");
    await expect(textarea).toBeVisible();
    await expect(textarea).toHaveValue(new RegExp(runtimeRepo.head_sha));
  });

  test("labels source-only reports separately from runtime reports", async ({
    page,
  }) => {
    await page.goto(`/repositories/${sourceRepo.repo}/`);
    await expect(
      page.getByText("Source checks only", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Track 2: Programs & tools", { exact: true }),
    ).toBeVisible();

    await page.goto(`/repositories/${runtimeRepo.repo}/`);
    await expect(
      page.getByText("Track 1: Transaction-handling", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Source checks only", { exact: true }),
    ).toHaveCount(0);
  });

  test("keeps the CI handoff for a fully scored project", async ({ page }) => {
    await page.goto(`/repositories/${completeRepo.repo.toLowerCase()}/`);
    await expect(
      page.getByRole("link", { name: "Add the CI check" }),
    ).toHaveAttribute(
      "href",
      `/developers/?repo=${encodeURIComponent(completeRepo.repo)}#ci-check`,
    );
  });
});

test("keeps library results separate from direct runtime evidence", async ({
  page,
}) => {
  const repo = audit.repos.find((row) => row.library_test?.passed === 0)!;
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await page.goto("/repositories/" + repo.repo.toLowerCase() + "/");
  await page.getByRole("button", { name: "Copy evidence" }).click();
  const brief = await page
    .getByLabel("Select and copy the evidence")
    .inputValue();
  expect(brief).toContain("Library only · " + repo.library_test!.package);
  expect(brief).not.toContain("Runtime test ·");
});

test("keeps report navigation and next steps touch accessible", async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/repositories/anza-xyz/kit/");
    await page.evaluate(() => document.fonts.ready);
    const targets = page.locator(
      "main nav a, main section[aria-labelledby=report-title] a",
    );
    for (const bounds of await targets.evaluateAll((links) =>
      links.map((a) => a.getBoundingClientRect().toJSON()),
    )) {
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.right).toBeLessThanOrEqual(width);
    }
    const explanation = page.locator("main details").first();
    await expect(explanation.locator("p")).toBeHidden();
    await explanation.locator("summary").click();
    await expect(explanation.locator("p")).toBeVisible();
    await expect(
      page.getByText("See how the 100-point score is formed"),
    ).toBeVisible();
  }
});

for (const [repo, tested_repo, tested_sha] of readerPins) {
  test(repo + " scopes its reader pass to pinned source", async ({ page }) => {
    const row = audit.repos.find((r) => r.repo === repo)!;
    const index = await (await page.request.get("/data.json")).json();
    const single = await (
      await page.request.get("/evidence/" + row.head_sha + ".json")
    ).json();
    for (const published of [
      single,
      index.repos.find((r: { repo: string }) => r.repo === repo),
    ]) {
      expect(published.head_sha).toBe(row.head_sha);
      expect(published.score).toBe(row.score);
      expect(published.runtime_evidence).toEqual({
        ...row.runtime_evidence,
        tested_repo,
        tested_sha,
      });
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw new Error("denied");
          },
        },
      }),
    );
    await page.goto("/repositories/" + repo + "/");
    const link = "https://github.com/" + tested_repo + "/tree/" + tested_sha;
    await expect(
      page.locator('#pq-evidence a[href="' + link + '"]'),
    ).toHaveCount(1);
    await expect(page.locator("#pq-evidence")).toContainText(
      "No stable release was verified",
    );
    await page.getByRole("button", { name: "Copy evidence" }).click();
    const text = await page
      .getByLabel("Select and copy the evidence")
      .inputValue();
    expect(text).toContain(row.head_sha);
    expect(text).toContain(link);
    expect(text).toContain("no stable release verified");
    if (repo !== tested_repo) expect(text).toContain("Cargo.lock");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
  });
}

test("keeps the measured Go PR score separate from the published score", async ({
  page,
}) => {
  const go = audit.repos.find(
    (repo) => repo.repo === "solana-foundation/solana-go",
  )!;
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`/repositories/${go.repo}/`);
  const ref = page.getByRole("link", { name: "PR #556", exact: true });
  await expect(
    page.getByRole("img", { name: new RegExp(`^${go.score} of 100 points,`) }),
  ).toBeVisible();
  if (
    go.head_sha === "4f34c4daa22a71a1a7976431342e0d5b1f2706b1" ||
    go.head_sha === "a289c7b6c6ab0c9a88a9dc521f620b9af4f1d3f4"
  ) {
    await expect(ref).toHaveAttribute(
      "href",
      `https://github.com/${go.repo}/pull/556`,
    );
    await expect(
      page.getByText("unreleased, not counted", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /100\/100 on the PR at cf3e56bb and 80\/100 on main at a289c7b6/,
      ),
    ).toBeVisible();
    for (const sha of [
      "cf3e56bb9805bac3b742cbdcb1a5d97ba3d60bae",
      "a289c7b6c6ab0c9a88a9dc521f620b9af4f1d3f4",
    ]) {
      await expect(
        page.getByRole("link", { name: sha.slice(0, 8), exact: true }),
      ).toHaveAttribute("href", `https://github.com/${go.repo}/commit/${sha}`);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  } else {
    await expect(ref).toHaveCount(0);
  }
  await page.goto("/repositories/anza-xyz/kit/");
  await expect(ref).toHaveCount(0);
});

test("keeps open proposals separate from the indexed result on narrow screens", async ({
  page,
}) => {
  const snapshot = await (
    await page.request.get("/source-refresh.json")
  ).json();
  expect(
    snapshot.repositories.map((row: { repo: string }) => row.repo).sort(),
  ).toEqual(audit.repos.map((row) => row.repo).sort());
  const row = snapshot.repositories.find(
    (item: { repo: string }) => item.repo === "anza-xyz/kit",
  );
  const kit = audit.repos.find((repo) => repo.repo === row.repo)!;
  test.skip(row.index !== kit.head_sha, "Observation predates this scan");
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`/repositories/${row.repo}/`);
  const summary = page
    .locator("summary")
    .filter({ hasText: "unreleased, not counted" });
  await summary.focus();
  await page.keyboard.press("Enter");
  for (const item of row.proposals) {
    await expect(
      page.getByRole("link", { name: item.ref, exact: true }),
    ).toHaveAttribute("href", item.url);
  }
  await expect(
    page.getByRole("img", { name: new RegExp(`^${kit.score} of 100 points,`) }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("keeps the configured validator source out of the uncounted list", async ({
  page,
}) => {
  const snapshot = await (
    await page.request.get("/source-refresh.json")
  ).json();
  const row = snapshot.repositories.find(
    (item: { repo: string }) => item.repo === "apfitzge/agave",
  );
  const fork = audit.repos.find((repo) => repo.repo === row.repo)!;
  test.skip(row.index !== fork.head_sha, "Observation predates this scan");
  await page.goto(`/repositories/${row.repo}/`);
  await expect(
    page
      .locator("details")
      .filter({ hasText: "unreleased, not counted" })
      .locator(`a[href$="/commit/${row.index}"]`),
  ).toHaveCount(0);
});
