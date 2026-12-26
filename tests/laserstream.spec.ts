import { datasetCredit } from "../lib/providers";
import { featuredCredit } from "../lib/providerSupport";
import { expect, test } from "@playwright/test";
import snapshot from "../public/laserstream.json";

test("LaserStream publishes sampled slot counts independently of modeled capacity", async ({
  request,
}) => {
  const response = await request.get("/laserstream.json");
  expect(response.ok()).toBeTruthy();
  const result = await response.json();
  expect(result).toEqual(snapshot);
  expect(snapshot.commitment).toBe("finalized");
  expect(snapshot.slots.length).toBeGreaterThan(0);
  expect(snapshot.slots.length).toBeLessThanOrEqual(1000);
  expect(snapshot.windows.week.blocks).toBeGreaterThanOrEqual(
    snapshot.windows.day.blocks,
  );
  for (const w of Object.values(snapshot.windows)) {
    expect(w.over8192).toBeGreaterThanOrEqual(w.over12288);
    expect(w.measured).toBeLessThanOrEqual(w.nonVotes);
    expect(w.scenarios.map((s) => s.adoption)).toEqual([10, 25, 50, 100]);
    expect(w.scenarios.at(-1)?.over8192).toBe(w.over8192);
    expect(w.scenarios.at(-1)?.over12288).toBe(w.over12288);
    expect(w.unsampledSlotNumbers + w.blocks).toBe(
      w.lastSlot - w.firstSlot + 1,
    );
    if (w.blocks <= snapshot.slots.length) {
      const rows = snapshot.slots.filter(
        (r) =>
          r.time * 1000 >
          Date.parse(w.lastTime) -
            (w === snapshot.windows.day ? 1 : 7) * 86400000,
      );
      for (const key of [
        "measured",
        "nonVotes",
        "over8192",
        "over12288",
        "observedCu",
      ] as const)
        expect(rows.reduce((n, r) => n + r[key], 0)).toBe(w[key]);
    }
  }
});
test("the replay links to attributed mainnet research on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/transactions/#laserstream");
  await page.getByRole("link", { name: /Finalized mainnet sample/ }).click();
  const section = page.locator("#helius-mainnet");
  await expect(section).toBeInViewport();
  const { service } = datasetCredit("/laserstream.json");
  if (!featuredCredit(service, Date.now())) {
    await expect(section).toContainText(service.source);
    await expect(
      section.getByRole("link", { name: "Powered by Helius LaserStream" }),
    ).toHaveCount(0);
  } else {
    await expect(
      section.getByRole("link", { name: "Powered by Helius LaserStream" }),
    ).toHaveAttribute("href", "https://www.helius.dev/laserstream");
  }
  await expect(section).toContainText(
    snapshot.windows.day.measured.toLocaleString("en-US"),
  );
  await expect(section.locator("tbody").last().locator("tr")).toHaveCount(4);
  const peak = section.getByRole("table", { name: /Modeled peak slot/ });
  const columns = await peak.locator("thead th").count();
  const last = peak.locator("tbody tr").last();
  await expect(last.locator("th,td")).toHaveCount(columns);
  await expect(last.locator("td").nth(6)).toHaveText(
    snapshot.windows.day.peak.scenarios[3].modeledShreds.toLocaleString(
      "en-US",
    ),
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
