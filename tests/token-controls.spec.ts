import { test, expect } from "@playwright/test";
import type report from "../data/token-controls.json";

test("Token-2022 workload comparison reconciles both groups at mobile width", async ({
  request,
  page,
}) => {
  const data: typeof report = await (
    await request.get("/token-controls.json")
  ).json();
  expect(
    new Set(
      data.pairs.flatMap(({ peak, control }) => [peak.slot, control.slot]),
    ).size,
  ).toBe(20);
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#token-controls");
  const panel = page.locator("#token-controls");
  for (const key of ["peak", "control"] as const) {
    const { measured, over12288 } = data.pairs.reduce(
      (sum, pair) => ({
        measured: sum.measured + pair[key].token2022.measured,
        over12288: sum.over12288 + pair[key].token2022.over12288,
      }),
      { measured: 0, over12288: 0 },
    );
    expect(
      data.aggregate[key === "peak" ? "peaks" : "controls"].token2022,
    ).toEqual({ measured, over12288 });
    await expect(panel).toContainText(
      over12288.toLocaleString("en-US") +
        " of " +
        measured.toLocaleString("en-US"),
    );
  }
  await panel.locator("summary").click();
  await expect(panel.getByText(/largest gaps/)).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
