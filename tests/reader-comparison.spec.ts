import { expect, test } from "@playwright/test";
import { readerProbe } from "../lib/reviewed";

type Outcome = {
  format: string;
  transaction: string;
  wireSha256: string;
  bytes: number;
  result: string;
};

type Variant = {
  id: string;
  version: string;
  outcomes: Outcome[];
};

const outcomeFields = ["format", "transaction", "wireSha256", "bytes"] as const;

test.describe("Allbridge reader comparison", () => {
  test("publishes locked, preview, and adapted reader evidence", async ({
    request,
  }) => {
    const response = await request.get("/interop.json");
    expect(response.ok()).toBeTruthy();
    const report = await response.json();
    const comparison = report.readerComparison;

    expect(comparison).toMatchObject({
      repo: readerProbe.repo,
      commit: readerProbe.commit,
      sha256: readerProbe.sha256,
      method: readerProbe.method,
      sdk: readerProbe.sdk,
    });
    expect(comparison.variants.map((variant: Variant) => variant.id)).toEqual([
      "locked",
      "preview",
      "adapted",
    ]);

    const [locked, preview, adapted] = comparison.variants as Variant[];
    expect(locked.outcomes).toEqual(readerProbe.outcomes);
    expect(locked.version).toBe(readerProbe.version);
    expect(preview.version).toMatch(/-experimental-/);
    expect(adapted.version).toBe(preview.version);
    const expected = [
      { count: 2, v2: 0 },
      { count: 3, v2: 0 },
      { count: 7, v2: 4 },
    ];
    for (const [index, variant] of (
      comparison.variants as Variant[]
    ).entries()) {
      expect(variant.outcomes).toHaveLength(7);
      expect(variant.outcomes).toEqual(
        expect.arrayContaining(
          readerProbe.outcomes.map((outcome) =>
            expect.objectContaining(
              Object.fromEntries(
                outcomeFields.map((field) => [field, outcome[field]]),
              ),
            ),
          ),
        ),
      );
      expect(
        variant.outcomes.filter(
          (outcome) =>
            outcome.format === "v2" && outcome.result === "roundtrip",
        ),
      ).toHaveLength(expected[index].v2);
      expect(
        variant.outcomes.filter((outcome) => outcome.result === "roundtrip"),
      ).toHaveLength(expected[index].count);
    }
  });

  test("explains the comparison on a phone-sized Interop page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 820 });
    await page.goto("/interop/#allbridge-comparison");
    const section = page.locator("#allbridge-comparison");
    await expect(section).toBeVisible();
    await expect(section).toContainText("--compare --json");
    await expect(section).toContainText("0/4");
    await expect(section).toContainText("4/4");
    await expect(section.getByText(/locked/i)).toBeVisible();
    await expect(
      section.getByText("Preview SDK", { exact: true }),
    ).toBeVisible();
    await expect(
      section.getByText("Preview + V2 decoder", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });
});
