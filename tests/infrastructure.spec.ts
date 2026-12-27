import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test.describe("SolPQ infrastructure sync", () => {
  test("publishes one coherent registry and protocol feed", async ({
    request,
  }) => {
    const response = await request.get("/infrastructure.json");
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.schemaVersion).toBe(1);
    expect(body.indexedAt).toMatch(/T/);
    expect(body.nodes.length).toBeGreaterThan(100);
    const ids = new Set(body.nodes.map((n: { repo: string }) => n.repo));
    for (const link of [...body.declarations, ...body.tests]) {
      expect(ids.has(link.repo)).toBe(true);
      expect(ids.has(link.upstream)).toBe(true);
    }
    expect(body.declarations.length).toBeGreaterThan(100);
    expect(body.validators.repositories.length).toBeGreaterThan(5);
    expect(body.gates.features.length).toBeGreaterThan(10);
    expect(body.protocol.proposals.length).toBeGreaterThan(1);
    expect(
      body.protocol.proposals.every((p: { id?: string }) =>
        /^SIMD-\d{4}$/.test(p.id ?? ""),
      ),
    ).toBeTruthy();
    expect(Array.isArray(body.validators.missing_release_sources)).toBeTruthy();
  });

  test("publishes the smaller quick-search projection without changing results", async ({
    request,
  }) => {
    const [fullResponse, searchResponse] = await Promise.all([
      request.get("/infrastructure.json"),
      request.get("/search.json"),
    ]);
    const full = await fullResponse.json();
    const search = await searchResponse.json();
    expect(search.schemaVersion).toBe(1);
    expect(search.nodes).toEqual(
      full.nodes.map(
        ({
          repo,
          pq,
          layer,
        }: {
          repo: string;
          pq: number | null;
          layer: string;
        }) => [repo, pq, layer],
      ),
    );
    expect(search.validators).toEqual(
      full.validators.repositories.map(
        ({
          repo,
          client_ids,
        }: {
          repo: string;
          client_ids: Array<{ name: string }>;
        }) => [repo, client_ids.map(({ name }) => name)],
      ),
    );
    expect(search.gates).toEqual(
      Object.entries(
        full.gates.metadata as Record<
          string,
          { title?: string; status?: string }
        >,
      ).map(([id, meta]: [string, { title?: string; status?: string }]) => [
        id,
        meta.title ?? null,
        meta.status ?? null,
      ]),
    );
  });

  test("explores the project graph and links to report and CI evidence", async ({
    page,
  }) => {
    await page.goto("/sync/#infrastructure");
    const section = page.locator("#infrastructure");
    await expect(section).toBeVisible();
    await expect(
      section.getByRole("link", { name: /Infrastructure JSON/i }),
    ).toBeVisible();
    const projects = section.locator("[aria-pressed]");
    await expect(projects.first()).toBeVisible();
    await section
      .getByRole("button", { name: "anza-xyz/agave", exact: true })
      .click();
    await expect(
      section.getByRole("link", { name: /PQ \d+\/100/ }),
    ).toHaveAttribute("href", /\/repositories\//);
    await expect(
      section.getByRole("link", { name: "Generate CI" }),
    ).toHaveAttribute("href", /\/developers\/\?/);
    await section.getByRole("button", { name: /Used by/ }).click();
    const neighbor = section.getByRole("button", { name: /↗/ }).first();
    const repo = (await neighbor.innerText()).replace(" ↗", "").trim();
    await neighbor.click();
    await expect(section.locator("h3")).toHaveText(repo);
    await page.reload();
    await expect(section.locator("h3")).toHaveText(repo);
    await section.getByRole("button", { name: "Uses", exact: true }).click();
    await expect(
      section.getByRole("button", { name: "anza-xyz/agave ↗", exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(/#infrastructure/);
  });

  test("filters validator upgrades and preserves a client deep link", async ({
    page,
  }) => {
    await page.goto("/sync/#validator-upgrades");
    const section = page.locator("#validator-upgrades");
    await expect(section).toBeVisible();
    const clients = section.locator("[aria-pressed]");
    await expect(clients.first()).toBeVisible();
    const before = await page.locator("#validator-upgrades h3").innerText();
    await section
      .getByRole("button", { name: /Frankendancer/ })
      .filter({ hasText: /^Frankendancer/ })
      .click();
    await expect(page).toHaveURL(/client=/);
    await expect(page.locator("#validator-upgrades h3")).not.toHaveText(before);
    await expect(
      section.getByRole("link", { name: /Release history/i }),
    ).toHaveAttribute("href", /github\.com/);
    await expect(
      section.getByRole("link", { name: "Generate CI" }),
    ).toHaveAttribute("href", /developers/);
  });

  test("finds the Alpenglow protocol mapping and exposes gate evidence", async ({
    page,
  }) => {
    await page.goto("/sync/#protocol-map");
    const section = page.locator("#protocol-map");
    await expect(section).toBeVisible();
    const search = section.getByPlaceholder("0759, Alpenglow or public key");
    await search.fill("Alpenglow");
    await expect(section).toContainText(/SIMD-\d{4}/);
    const results = section.locator("[aria-pressed]");
    await expect(results.first()).toBeVisible();
    await results.first().click();
    await expect(page).toHaveURL(/simd=/);
    await expect(
      section
        .getByRole("link", { name: /Proposal|Read proposal|Agave|Firedancer/i })
        .first(),
    ).toBeVisible();
    await section.getByLabel("Mainnet gate").selectOption("mapped");
    await expect(section).toContainText(/Mainnet|No mainnet gate mapped/);
  });

  test("keeps all infrastructure sections usable on a narrow viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/sync/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
    for (const id of ["infrastructure", "validator-upgrades", "protocol-map"]) {
      const section = page.locator("#" + id);
      await section.scrollIntoViewIfNeeded();
      await expect(section).toBeInViewport();
    }
  });
});

test.describe("Infrastructure Lab", () => {
  test("publishes the modeled demand contract without private source fields", async ({
    request,
  }) => {
    const response = await request.get("/validator-demand.json");
    expect(response.ok()).toBeTruthy();
    const report = await response.json();
    expect(report).toMatchObject({
      schemaVersion: 1,
      source: "Helius LaserStream",
      cluster: "mainnet-beta",
      commitment: "finalized",
    });
    expect(report.blocks).toBeGreaterThan(4_000);
    expect(report.intervals).toHaveLength(32);
    let blocks = 0;
    const totals = report.scenarios.map(() => ({ eight: 0, twelve: 0 }));
    for (const window of report.intervals) {
      blocks += window.blocks;
      expect(window.blocks).toBeGreaterThanOrEqual(4000);
      for (const [i, row] of window.scenarios.entries()) {
        expect(row.adoption).toBe(report.scenarios[i].adoption);
        totals[i].eight += row.eight;
        totals[i].twelve += row.twelve;
      }
    }
    expect(blocks).toBe(report.blocks);
    for (const [i, row] of report.scenarios.entries()) {
      expect(row.eight.bytes).toBe(totals[i].eight);
      expect(row.twelve.bytes).toBe(totals[i].twelve);
    }
    expect(report.scenarios).toHaveLength(4);
    expect(
      report.scenarios.map(
        (scenario: { adoption: number }) => scenario.adoption,
      ),
    ).toEqual([10, 25, 50, 100]);
    expect(JSON.stringify(report)).not.toMatch(
      /signature|hostname|\/Users\/|\.sqlite/i,
    );
  });

  test("switches adoption and exposes a keyboard-readable interval selection", async ({
    page,
  }) => {
    await page.goto("/research/infrastructure/");
    const demand = page.locator("#demand");
    await expect(
      demand.getByRole("heading", { name: "Ledger demand" }),
    ).toBeVisible();
    await expect(
      demand.getByRole("button", { name: "100%", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");

    await demand.getByRole("button", { name: "10%", exact: true }).click();
    await expect(
      demand.getByRole("button", { name: "10%", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#budget")).toContainText("10% PQ adoption");

    const range = demand.getByRole("slider", { name: "15-minute window" });
    const firstValue = await range.getAttribute("aria-valuetext");
    await range.press("End");
    const lastValue = await range.getAttribute("aria-valuetext");
    expect(lastValue).toBeTruthy();
    expect(lastValue).not.toBe(firstValue);
    await expect(
      demand.getByRole("table", { name: "Packed MB per observed block" }),
    ).toBeVisible();
  });

  test("validates the drive projection and recovers from invalid input", async ({
    page,
  }) => {
    await page.goto("/research/infrastructure/#budget");
    const budget = page.locator("#budget");
    const drive = budget.getByLabel("Drive capacity (TB)");
    await drive.fill("0");
    await expect(budget.getByRole("alert")).toContainText("at least 0.01");
    await drive.fill("3.84");
    await expect(
      budget.getByRole("table", { name: "Projected host writes" }),
    ).toBeVisible();
    await expect(budget).toContainText("DWPD");
    const model = await (
      await page.request.get("/validator-demand.json")
    ).json();
    const daily =
      ((model.scenarios.at(-1).twelve.bytes / model.blocks) * 5 * 86400) / 1e12;
    await expect(budget.getByRole("row").last()).toContainText(
      (daily / 3.84).toFixed(4),
    );
  });

  test("imports a sanitized collector fixture and rejects malformed input", async ({
    page,
  }) => {
    const fixture = execFileSync(
      "python3",
      ["scripts/validator_io.py", "--fixture"],
      {
        cwd: process.cwd(),
        encoding: "utf8",
      },
    );
    await page.goto("/research/infrastructure/#telemetry");
    const telemetry = page.locator("#telemetry");
    await expect(
      telemetry.getByRole("heading", { name: /Validator disk I\/O/i }),
    ).toBeVisible();
    const upload = telemetry.locator('input[type="file"]');
    await upload.setInputFiles({
      name: "validator-io-fixture.json",
      mimeType: "application/json",
      buffer: Buffer.from(fixture),
    });
    await expect(telemetry).toContainText("Synthetic example");
    await expect(
      telemetry.getByRole("button", { name: /Clear report/i }),
    ).toBeVisible();
    await telemetry.getByRole("button", { name: /Clear report/i }).click();
    await expect(telemetry).not.toContainText("Synthetic example");

    await upload.setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"host":"private-machine","devices":[]}'),
    });
    await expect(telemetry.getByRole("alert")).toContainText(
      /invalid|schema|report/i,
    );
    await expect(telemetry).not.toContainText("private-machine");
    for (const payload of [
      { ...JSON.parse(fixture), host: "private-machine" },
      { ...JSON.parse(fixture), metrics: { slotLag: -1 } },
      {
        ...JSON.parse(fixture),
        devices: Array(2).fill(JSON.parse(fixture).devices[0]),
      },
    ]) {
      await upload.setInputFiles({
        name: "invalid.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(payload)),
      });
      await expect(telemetry.getByRole("alert")).toBeVisible();
      await expect(telemetry).not.toContainText("Synthetic example");
    }
  });

  test("has no horizontal overflow at the lab's mobile breakpoint", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/research/infrastructure/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    for (const id of ["demand", "budget", "telemetry", "method"]) {
      await expect(page.locator("#" + id)).toBeAttached();
    }
  });
});

test("compares adjacent observations with separate block denominators", async ({
  page,
  request,
}) => {
  const samples = await Promise.all(
    ["demand", "followup"].map(async (name) =>
      (await request.get("/validator-" + name + ".json")).json(),
    ),
  );
  expect(samples[0].end).toBe(samples[1].start);
  expect(samples[1].intervals).toHaveLength(12);
  expect(samples[1].blocks).toBe(49943);
  expect(samples[1].transactions).toBe(18353742);
  await page.goto("/research/infrastructure/");
  const rows = page.locator("#replication tbody tr");
  for (const adoption of [100, 25]) {
    await page
      .getByRole("button", { name: adoption + "%", exact: true })
      .click();
    for (const [i, sample] of samples.entries()) {
      const scenario = sample.scenarios.find(
        (s: { adoption: number }) => s.adoption === adoption,
      );
      await expect(rows.nth(i).locator("td")).toHaveText([
        (scenario.eight.bytes / sample.blocks / 1e6).toFixed(3),
        (scenario.twelve.bytes / sample.blocks / 1e6).toFixed(3),
        ((scenario.twelve.bytes / scenario.eight.bytes - 1) * 100).toFixed(2) +
          "%",
      ]);
    }
  }
});
