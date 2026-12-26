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

import study from "../public/mainnet-week.json";
test("program rankings switch samples and reconcile direct signer evidence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/research/#program-overflow");
  const area = page.locator("#program-overflow");
  const rows = area.locator("tbody tr");
  await expect(rows).toHaveCount(snapshot.windows.day.programs.length);
  await area.getByRole("button", { name: "Stream · 7 days" }).click();
  await expect(rows).toHaveCount(snapshot.windows.week.programs.length);
  await area.getByRole("button", { name: "Weekly RPC" }).click();
  const programs = Object.entries(study.groups).filter(([k]) =>
    k.startsWith("program:"),
  );
  await expect(rows).toHaveCount(programs.length);
  await area.getByRole("button", { name: "Over 12 KiB" }).click();
  const values = await rows.locator("td:nth-child(5)").allTextContents();
  expect(values.map((v) => Number(v.replaceAll(",", "")))).toEqual(
    programs.map(([, c]) => c.over12288).sort((a, b) => b - a),
  );
  for (const [k, c] of programs) {
    const row = rows.filter({ hasText: k.slice(8) });
    await expect(row.locator("td").first()).toHaveText(
      c.measured.toLocaleString("en-US"),
    );
  }
  const evidence = study as typeof study & {
    programReplay?: {
      program: string;
      signers: Record<
        string,
        { measured: number; over8192: number; over12288: number }
      >;
    };
  };
  if (evidence.programReplay) {
    const { program, signers } = evidence.programReplay;
    const counts = programs.find(([k]) => k === "program:" + program)![1];
    for (const k of ["measured", "over8192", "over12288"] as const)
      expect(Object.values(signers).reduce((n, r) => n + r[k], 0)).toEqual(
        counts[k],
      );
    await expect(page.locator("#squads-signers tbody tr")).toHaveCount(
      Object.keys(signers).length,
    );
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
