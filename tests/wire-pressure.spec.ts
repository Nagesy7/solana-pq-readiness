import { expect, test } from "@playwright/test";
import snapshot from "../public/wire-pressure.json";
test("fee and size samples reconcile without double counting", async ({
  request,
}) => {
  expect(await (await request.get("/wire-pressure.json")).json()).toEqual(
    snapshot,
  );
  const { all, token } = snapshot.weekly;
  expect(all.count).toBe(17204);
  expect(token.count).toBe(9734);
  for (const population of [all, token]) {
    expect(population.bySigners.reduce((n, r) => n + r.count, 0)).toBe(
      population.count,
    );
    expect(
      population.candidateStillOver +
        population.candidateWithinLimit +
        population.noCandidate,
    ).toBe(population.count);
    expect(population.creationCandidate).toBeLessThanOrEqual(
      population.directCreate,
    );
    expect(population.families.reduce((n, r) => n + r.count, 0)).toBe(
      token.count,
    );
    expect(
      population.signatureSlotLowerBound.bySlots.reduce(
        (n, r) => n + r.count,
        population.signatureSlotLowerBound.impossibleRetainingOne,
      ),
    ).toBe(population.count);
    expect(population.signatureSlotLowerBound.bySlots[0]).toEqual({
      slots: 1,
      count: population.oneSlotWouldFit,
    });
  }
  for (const family of token.families)
    expect(
      family.signatureSlotLowerBound.bySlots.reduce(
        (n, r) => n + r.count,
        family.signatureSlotLowerBound.impossibleRetainingOne,
      ),
    ).toBe(family.count);
  for (const sample of [snapshot.stream, snapshot.constrained]) {
    expect(sample.scenarios).toHaveLength(8);
    for (const r of sample.scenarios) {
      const { overCap, cuLimited, byteLimited } = r.excluded;
      expect(r.packed + overCap + cuLimited + byteLimited).toBe(sample.rows);
      expect(
        r.leaderLamports +
          Object.values(r.excludedLamports).reduce((a, b) => a + b, 0),
      ).toBe(sample.baseline.find((b) => b.cap === r.cap)!.leaderLamports);
    }
  }
});
test("mobile users can switch overflow and fee populations independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#wire-pressure");
  const pane = page.locator("#wire-pressure");
  await expect(pane).toBeInViewport();
  await pane.getByRole("button", { name: "All overflows" }).click();
  await expect(pane.locator("[aria-live]").first()).toContainText(
    "12,207 of 17,204",
  );
  await expect(
    pane.getByRole("heading", { name: "Byte-only signature-slot lower bound" }),
  ).toBeVisible();
  await expect(pane).toContainText("This is a byte lower bound");
  await pane.locator("summary").first().click();
  await expect(
    pane
      .getByRole("table", { name: "Overflow signer counts" })
      .locator("tbody tr"),
  ).toHaveCount(snapshot.weekly.all.bySigners.length);
  await pane.getByRole("button", { name: "Weekly stress cases" }).click();
  await pane.getByRole("button", { name: "8 KiB", exact: true }).click();
  const last = pane
    .getByRole("table", { name: "Modeled leader fee density" })
    .locator("tbody tr")
    .last();
  await expect(last.locator("td").nth(5)).toHaveText("1,847");
  await pane.getByRole("button", { name: "12 KiB", exact: true }).click();
  await expect(last.locator("td").nth(5)).toHaveText("2,018");
  await pane.getByRole("button", { name: "Stream slots" }).click();
  await expect(last.locator("td").nth(5)).toHaveText("352");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
