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
  const comparison = section.getByText(/The 24-hour sample matched all/);
  if (snapshot.generatedAt === "2026-12-27T19:56:18.972Z") {
    await expect(comparison).toContainText("399,279 slots");
    await expect(comparison).toContainText("546 slot numbers");
    await expect(section).toContainText("1,440 of 1,440 minutes observed");
    await expect(section).toContainText("7 days · partial");
    await expect(section).toContainText("1,459 / 10,080");
    await expect(section).toContainText("3,455,785");
  } else {
    await expect(comparison).toHaveCount(0);
  }
  await expect(page.locator("#stream-coverage")).toContainText("Earlier pilot");
  await expect(section.locator("tbody").last().locator("tr")).toHaveCount(4);
  await expect(
    section.getByRole("heading", {
      name: "Peak compute in the current sample",
    }),
  ).toBeVisible();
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
  const { day, week } = snapshot.windows;
  const longer = area.getByRole("button", { name: /Stream · 7 days/ });
  if (
    day.firstSlot === week.firstSlot &&
    day.lastSlot === week.lastSlot &&
    day.blocks === week.blocks
  ) {
    await expect(longer).toHaveCount(0);
    await expect(
      page.getByText(/The same sample currently appears/),
    ).toBeVisible();
  } else {
    await longer.click();
    await expect(rows).toHaveCount(week.programs.length);
  }
  if (day.observedMinutes < 1440)
    await expect(
      area.getByRole("button", { name: "Stream · 24 hours · partial" }),
    ).toBeVisible();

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

test("frozen RPC and stream intervals reproduce coverage and verified slots", async ({
  request,
  page,
}) => {
  const result = await request.get("/stream-coverage.json");
  expect(result.ok()).toBeTruthy();
  const c = await result.json();
  function expand(ranges: number[][]) {
    let last = c.firstSlot - 1;
    return ranges.flatMap(([a, b]) => {
      expect(a).toBeGreaterThan(last);
      expect(b).toBeGreaterThanOrEqual(a);
      expect(b).toBeLessThanOrEqual(c.lastSlot);
      last = b;
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    });
  }
  const sample = new Set(expand(c.sampledRanges)),
    rpc = new Set(expand(c.returnedRanges));
  expect(sample.size).toBe(c.sampled);
  expect(rpc.size).toBe(c.returned);
  expect([...sample].filter((s) => !rpc.has(s))).toHaveLength(
    c.sampledNotReturned,
  );
  expect([...rpc].filter((s) => !sample.has(s))).toHaveLength(
    c.returnedNotSampled,
  );
  expect(c.lastSlot - c.firstSlot + 1 - rpc.size).toBe(c.notReturned);
  const runs = [...rpc].reduce<number[][]>(
    (groups, s) => {
      if (!sample.has(s)) {
        if (groups.at(-1)?.length) groups.push([]);
      } else groups.at(-1)!.push(s);
      return groups;
    },
    [[]],
  );
  const longest = runs.sort((a, b) => b.length - a.length)[0];
  expect(c.longestRun).toEqual({
    firstSlot: longest[0],
    lastSlot: longest.at(-1),
    blocks: longest.length,
  });
  expect(new Set(c.matchedSlots).size).toBe(4);
  expect(c.support).toEqual(
    datasetCredit("/stream-coverage.json").service.metadata.support,
  );
  expect(c.summarySha256).toHaveLength(c.matchedSlots.length);
  for (const hash of c.summarySha256) expect(hash).toMatch(/^[a-f0-9]{64}$/);
  for (const s of c.matchedSlots)
    expect(sample.has(s) && rpc.has(s)).toBe(true);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/research/#stream-coverage");
  const area = page.locator("#stream-coverage");
  await expect(area).toContainText(
    c.returnedNotSampled.toLocaleString("en-US"),
  );
  await expect(
    area.getByRole("link", { name: /Download slot ranges/ }),
  ).toHaveAttribute("href", "/stream-coverage.json");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("Token-2022 concentration reconciles the fixed distribution at mobile width", async ({
  page,
  request,
}) => {
  const response = await request.get("/token-slot-distribution.json");
  const data = await response.json();
  const pairs: number[][] = data.blocksByOverflowCount;
  expect(pairs.reduce((sum, [n, f]) => sum + n * f, 0)).toBe(
    data.tokenOver12288,
  );
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#token-slot-distribution");
  const chart = page.locator("#token-slot-distribution");
  await expect(chart).toContainText("32,751");
  await expect(chart).toContainText("44,909");
  await expect(chart).toContainText("1,225 blocks");
  expect(await chart.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("peak signer counts reconcile with the top ten histogram blocks", async ({
  request,
  page,
}) => {
  const data = await (await request.get("/token-peaks.json")).json();
  const distribution = await (
    await request.get("/token-slot-distribution.json")
  ).json();
  const top = distribution.blocksByOverflowCount
    .slice()
    .reverse()
    .flatMap(([n, f]: number[]) => Array(Math.min(f, 10)).fill(n))
    .slice(0, 10);
  expect(data.slots.map((s: { oversized: number }) => s.oversized)).toEqual(
    top,
  );
  expect(data.outcomes.successful + data.outcomes.failed).toBe(data.over12288);
  expect(data.mixed).toMatchObject({
    newlyFundedFit: 1,
    zeroPreBalanceFit: 162,
  });
  for (const { signers, count } of data.signerCounts) {
    const buckets = data.mixed.capacity.filter(
      (r: { signers: number }) => r.signers === signers,
    );
    expect(
      buckets.reduce((n: number, r: { count: number }) => n + r.count, 0),
    ).toBe(count);
    if (signers === 12)
      expect(buckets).toEqual([{ signers, maxPQ: 2, count: 1596 }]);
  }
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#token-slot-distribution");
  const panel = page.locator("#token-slot-distribution details");
  await panel.locator("summary").click();
  await expect(panel).toContainText("1,762 of these 1,763");
  await expect(panel).toContainText("866 originally succeeded");
  await expect(panel).toContainText("730 failed");
  await expect(panel).toContainText("1,601 over the limit");
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
