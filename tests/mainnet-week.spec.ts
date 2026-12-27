import { createHash } from "node:crypto";
import { test, expect } from "@playwright/test";
import snapshot from "../public/mainnet-week.json";

test("the public slot file reproduces the weekly and high-compute headlines", async ({
  request,
}) => {
  const result = await request.get("/mainnet-week.json");
  expect(await result.json()).toEqual(snapshot);
  const csv = await request.get("/mainnet-week-slots.csv");
  expect(
    createHash("sha256")
      .update(await csv.body())
      .digest("hex"),
  ).toBe(snapshot.provenance.csvSha256);
  const [header, ...lines] = (await csv.text()).trim().split("\n");
  expect(header).toBe(
    "slot,unix_time,non_votes,unencodable,measured,over8192,over12288,execution_cu",
  );
  const rows = lines.map((r) => r.split(",").map(Number));
  expect(rows.length + snapshot.unavailable.length).toBe(10080);
  const slots = rows.map((r) => r[0]);
  expect(new Set(slots).size).toBe(rows.length);
  const missing = new Set(snapshot.unavailable);
  const targets = snapshot.bounds
    .slice(0, -1)
    .flatMap((a, i) =>
      Array.from(
        { length: 1440 },
        (_, j) =>
          a + Math.floor(((snapshot.bounds[i + 1] - a) * (2 * j + 1)) / 2880),
      ),
    );
  expect(slots).toEqual(targets.filter((s) => !missing.has(s)));
  const sorted = [...rows].sort((a, b) => b[7] - a[7] || a[0] - b[0]);
  for (const [sample, group] of [
    [rows, snapshot],
    [sorted.slice(0, Math.ceil(rows.length / 10)), snapshot.highLoad],
  ] as const) {
    expect(sample.length).toBe(group.blocks);
    expect(
      [2, 3, 4, 5, 6, 7].map((i) => sample.reduce((s, r) => s + r[i], 0)),
    ).toEqual([
      group.nonVotes,
      group.unencodable,
      group.groups.all.measured,
      group.groups.all.over8192,
      group.groups.all.over12288,
      group.cu,
    ]);
    expect(group.curve).toHaveLength(17);
    expect(group.curve).toEqual([...group.curve].sort((a, b) => b - a));
    expect(group.curve[8]).toBe(group.groups.all.over12288);
    for (const [i, outcome] of group.packingOutcomes.entries()) {
      const row = group.packing[i];
      expect(outcome.adoption).toBe(row.adoption);
      expect(outcome.more + outcome.equal + outcome.fewer).toBe(group.blocks);
      expect(
        outcome.constrained.filter((b) => b.packed12 < b.packed8),
      ).toHaveLength(outcome.fewer);
      const lost = outcome.constrained.reduce(
        (total, b) => total + b.wireGain - (b.packed12 - b.packed8),
        0,
      );
      expect(row.packed12 - row.packed8).toBe(
        row.over8192 - row.over12288 - lost,
      );
    }
    const deltas = new Map(
      group.packingOutcomes[3].constrained.map((b) => [
        b.slot,
        b.packed12 - b.packed8,
      ]),
    );
    const counts = sample.map((r) => deltas.get(r[0]) ?? r[5] - r[6]);
    expect(counts.filter((n) => n > 0)).toHaveLength(
      group.packingOutcomes[3].more,
    );
    expect(counts.reduce((a, b) => a + b, 0)).toBe(
      group.packing[3].packed12 - group.packing[3].packed8,
    );
    expect(group.packing[3].over8192).toBe(group.curve[0]);
  }
});

test("the public concentration artifact ranks overflow tails from the slot CSV", async ({
  request,
}) => {
  const csv = await request.get("/mainnet-week-slots.csv");
  const [header, ...lines] = (await csv.text()).trim().split("\n");
  expect(header).toBe(
    "slot,unix_time,non_votes,unencodable,measured,over8192,over12288,execution_cu",
  );
  const rows = lines.map((line) => line.split(",").map(Number));
  const populations = [
    { key: "all", rows },
    {
      key: "highLoad",
      rows: [...rows]
        .sort((a, b) => b[7] - a[7] || a[0] - b[0])
        .slice(0, Math.ceil(rows.length / 10)),
    },
  ] as const;
  const expected = Object.fromEntries(
    populations.map(({ key, rows: sample }) => [
      key,
      {
        blocks: sample.length,
        measured: sample.reduce((sum, row) => sum + row[4], 0),
        topBlocks: Math.ceil(sample.length / 100),
        limits: [5, 6].map((column, index) => {
          const ranked = [...sample]
            .sort((a, b) => b[column] - a[column] || a[0] - b[0])
            .slice(0, Math.ceil(sample.length / 100));
          return {
            kib: index ? 12 : 8,
            affectedBlocks: sample.filter((row) => row[column] > 0).length,
            overflows: sample.reduce((sum, row) => sum + row[column], 0),
            topOverflows: ranked.reduce((sum, row) => sum + row[column], 0),
            topMeasured: ranked.reduce((sum, row) => sum + row[4], 0),
            peakSlot: ranked[0][0],
            peakCount: ranked[0][column],
          };
        }),
      },
    ]),
  );
  const artifact = await request.get("/block-concentration.json");
  expect(artifact.status()).toBe(200);
  expect(await artifact.json()).toMatchObject({
    schemaVersion: 1,
    attribution: snapshot.attribution,
    start: snapshot.start,
    endExclusive: snapshot.endExclusive,
    csv: "/mainnet-week-slots.csv",
    csvSha256: snapshot.provenance.csvSha256,
    ...expected,
  });
});

test("the research page explains overflow concentration with both wire limits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/research/#mainnet-week");
  const concentration = page.getByRole("group", {
    name: "Overflow concentration",
  });
  await expect(concentration).toBeVisible();
  await expect(concentration).toContainText("5.66%");
  await expect(concentration).toContainText("23.79%");
  await page.getByRole("button", { name: "Highest CU", exact: false }).click();
  await expect(concentration).toContainText("27.61%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("weekly scenarios preserve filters and expose exact cap counts on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/");
  await page
    .getByRole("link", { name: /Compare limits and signer counts/ })
    .click();
  await expect(page).toHaveURL("/research/#mainnet-week");
  const section = page.locator("#mainnet-week");
  const slider = section.getByRole("slider", {
    name: "Transaction size limit",
  });
  await expect(section).toBeInViewport();
  await section
    .getByRole("button", { name: "Highest CU", exact: false })
    .click();
  const packing = section.locator("#weekly-packing");
  await expect(packing).toContainText(
    "+" +
      (
        snapshot.highLoad.packing[3].packed12 -
        snapshot.highLoad.packing[3].packed8
      ).toLocaleString("en-US"),
  );
  await packing.locator("summary").click();
  const first = snapshot.highLoad.packingOutcomes[3].constrained[0];
  await expect(packing.getByRole("link").first()).toHaveAttribute(
    "href",
    "https://explorer.solana.com/block/" + first.slot,
  );
  await expect(
    packing.locator("tbody tr").first().locator("td").last(),
  ).toHaveText(String(first.packed12 - first.packed8));
  await packing.getByRole("button", { name: "10%", exact: true }).click();
  await expect(packing.locator("details")).toHaveCount(0);
  await slider.press("End");
  await expect(slider).toHaveValue("16384");
  await expect(section.locator("#week-result")).toContainText(
    snapshot.highLoad.curve[16].toLocaleString("en-US") + " over",
  );
  await slider.press("Home");
  await expect(section.locator("#week-result")).toContainText(
    snapshot.highLoad.curve[0].toLocaleString("en-US") + " over",
  );
  await section
    .getByRole("button", { name: "Successful", exact: true })
    .click();
  const table = section.getByRole("table", {
    name: "Modeled overflow by signer count",
  });
  await expect(
    table.locator("tbody tr").nth(1).locator("td").first(),
  ).toHaveText(
    snapshot.highLoad.groups["success:2"].measured.toLocaleString("en-US"),
  );
  await section
    .getByRole("button", { name: "All blocks", exact: true })
    .click();
  await expect(
    table.locator("tbody tr").nth(1).locator("td").first(),
  ).toHaveText(snapshot.groups["success:2"].measured.toLocaleString("en-US"));
  await section.locator("summary").filter({ hasText: "Daily samples" }).click();
  await expect(
    section.getByRole("table", { name: /Daily sample/ }).locator("tbody tr"),
  ).toHaveCount(7);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("provider comparison separates disagreements, duplicate and absent slots locally", async ({
  page,
  request,
}) => {
  const [header, a, b] = (
    await (await request.get("/mainnet-week-slots.csv")).text()
  ).split("\n");
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/research/#data-providers");
  const section = page.locator("#data-providers");
  await section.getByText("Compare another provider’s slots").click();
  const status = section.locator("[role=status]");
  const csv = async (...rows: string[]) =>
    section.locator("input[type=file]").setInputFiles({
      name: "sample.csv",
      mimeType: "text/csv",
      buffer: Buffer.from([header, ...rows].join("\n")),
    });
  await csv(a, b.replace(/,\d+$/, ",0"), "1,1,1,0,1,0,0,0");
  await expect(status).toContainText(
    "2 shared slots · 1 identical row · 1 different row",
  );
  await expect(status).toContainText("1 only in your file");
  await csv(a, a);
  await expect(status).toContainText("duplicate slot");
  await csv("1,1,1,0,1,0,0,0");
  await expect(status).toContainText("No shared slots");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("two-signer lookup rates use matching populations at both wire limits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/research/#lookup-budget");
  const panel = page.locator("#lookup-budget");
  await expect(panel).toBeInViewport();
  for (const sample of [snapshot, snapshot.highLoad]) {
    if (sample === snapshot.highLoad)
      await page.getByRole("button", { name: /Highest CU · top 10%/ }).click();
    const lookup = sample.groups["lookup:2"],
      plain = sample.groups["static:2"];
    for (const key of ["measured", "over8192", "over12288"] as const) {
      expect(lookup[key] + plain[key]).toBe(sample.groups["signers:2"][key]);
    }
    for (const cap of [8, 12]) {
      await panel
        .getByRole("button", { name: cap + " KiB", exact: true })
        .click();
      await expect(panel).toContainText(
        cap === 8 ? "724 bytes left" : "4,820 bytes left",
      );
      for (const row of [lookup, plain]) {
        const count = cap === 8 ? row.over8192 : row.over12288;
        await expect(panel).toContainText(
          count.toLocaleString("en-US") +
            " of " +
            row.measured.toLocaleString("en-US") +
            " (" +
            ((100 * count) / row.measured).toFixed(2) +
            "%)",
        );
      }
      expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(
        0,
      );
    }
  }
});
