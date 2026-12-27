import { expect, test } from "@playwright/test";
import data from "../public/fee-stress.json";

test("constrained fee replay preserves paired totals and exclusions", async ({
  request,
}) => {
  expect(await (await request.get("/fee-stress.json")).json()).toEqual(data);
  expect(data.observedBlocks).toBe(37_000);
  expect(data.blocks).toBeGreaterThan(0);
  expect(data.blocks).toBeLessThanOrEqual(data.observedBlocks);
  expect(data.observedFeeTooLow).toBe(0);
  expect(data.scenarios).toHaveLength(8);
  for (const scenario of data.scenarios) {
    const baseline = data.baseline.find((row) => row.cap === scenario.cap)!;
    const modeled = scenario.modeled;
    expect(scenario.packedDelta).toBe(modeled.packed - baseline.packed);
    expect(scenario.leaderLamportsDelta).toBe(
      modeled.leaderLamports - baseline.leaderLamports,
    );
    expect(modeled.packedBytes).toBeGreaterThanOrEqual(modeled.packed);
    expect(modeled.packedCu).toBeGreaterThanOrEqual(0);
    expect(scenario.byteLimitedBlocks).toBeLessThanOrEqual(data.blocks);
    expect(scenario.cuLimitedBlocks).toBeLessThanOrEqual(data.blocks);
    expect(
      modeled.excluded.overCap +
        modeled.excluded.byteLimited +
        modeled.excluded.cuLimited,
    ).toBe(data.rows - modeled.packed);
  }
});

test("mobile constrained fee replay exposes the fixed scope and evidence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/research/#fee-stress");
  const section = page.locator("#fee-stress");
  await expect(section).toBeInViewport();
  await expect(section).toContainText(data.blocks.toLocaleString("en-US"));
  await expect(section).toContainText(
    data.observedBlocks.toLocaleString("en-US"),
  );
  await expect(
    section.getByRole("link", { name: /Download evidence/ }),
  ).toHaveAttribute("href", "/fee-stress.json");
  await expect(
    section.getByRole("table", {
      name: "Conditional fee density in constrained blocks",
    }),
  ).toHaveCount(1);
  const table = section.getByRole("table", {
    name: "Conditional fee density in constrained blocks",
  });
  const columns = await table.locator("thead th").count();
  for (const row of await table.locator("tbody tr").all())
    await expect(row.locator("th, td")).toHaveCount(columns);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("order sensitivity preserves the sign of the cap delta", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#fee-order");
  const chart = page.locator("#fee-order");
  await expect(chart).toContainText("778 fewer");
  await expect(chart).toContainText("-946");
  await chart.getByRole("button", { name: "50%", exact: true }).click();
  await expect(chart).toContainText("922 more");
  await expect(chart).toContainText("+924");
  await expect(chart).toContainText("+0.066673289 SOL");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
