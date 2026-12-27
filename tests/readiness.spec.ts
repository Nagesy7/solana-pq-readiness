import { execFileSync } from "node:child_process";
import constellation from "../data/constellation.json";
import { readerSource } from "../lib/readerSource";
import rpc from "../data/edgenet-version-ceiling.json";
import { retestQueue } from "../lib/retest-queue";

import { expect, test } from "@playwright/test";
import snapshot from "../data/scoreboard.json";
import type channels from "../data/sdk-channels.json";
import protocol from "../data/protocol-map.json";
import clients from "../data/clients.json";
import { releaseMatrix } from "../lib/interop-report";
import {
  decisionTopics,
  deriveReadiness,
  readerSummary,
  type ReadinessSources,
  rate,
  readiness,
  readinessCopy,
  readinessExport,
} from "../lib/readiness";

test("zero denominators display No data", () => {
  expect(rate(0, 0).display).toBe("No data");
  expect(rate(2, 0).display).toBe("No data");
  const empty = deriveReadiness({
    snapshot: { ...snapshot, repos: [] },
  });
  expect(empty.readers.coverage.display).toBe("No data");
  expect(empty.readers.success.display).toBe("No data");
  expect(empty.readers.verified.display).toBe("No data");
  expect(readerSummary(empty.readers.success)).toBe(
    "Direct reader tests · No data",
  );
  expect(readinessCopy(empty)).not.toContain("0 of 0");
  expect(empty.software.stable.display).toBe(readiness.software.stable.display);
});

test("derives named reader rates from the frozen snapshot", () => {
  const inputs = archivedInputs(baseline);
  const snapshot = inputs.snapshot;
  const readiness = deriveReadiness(inputs);
  expect(readiness.readers.eligible).toBe(
    snapshot.repos.filter((row) => !row.source_only && !row.no_reader).length,
  );
  expect(readiness.readers.passed).toBe(snapshot.runtime_counts.PASSED);
  expect(readiness.readers.failed).toBe(snapshot.runtime_counts.FAILED);
  expect(readiness.readers.coverage.display).toBe(
    readiness.readers.tested + " of " + readiness.readers.eligible,
  );
  expect(readiness.readers.verified.numerator).toBe(readiness.readers.passed);
  expect(readiness.scoring.track1).toBe("50/20/10/20");
  expect(readiness.scoring.average).toBe(snapshot.avg_score);
});

test("keeps stable, preview and source-pinned results separate", () => {
  const readiness = deriveReadiness(archivedInputs(baseline));
  expect(readiness.software.stable.display).toBe("0 of 3");
  expect(readiness.software.preview.display).toBe("2 of 2");
  const sourcePasses = readiness.readers.rows.filter(
    (row) => row.kind === "direct_pass",
  );
  expect(sourcePasses).toHaveLength(2);
  expect(sourcePasses.every((row) => row.channel === "source")).toBeTruthy();
  expect(
    sourcePasses.find((row) => row.repo === "apfitzge/agave")?.testedRepo,
  ).toBe("blueshift-gg/agave-sdk");
  expect(
    readiness.software.sdk.find(
      (row) =>
        row.name === "agave-transaction-view" && row.version === "10.1.0",
    )?.kind,
  ).toBe("direct_fail");
  expect(
    readiness.software.sdk.find(
      (row) => row.name === "@solana/web3.js" && row.version === "1.99.0",
    )?.kind,
  ).toBe("direct_fail");
  expect(readiness.readers.noReader).toBe(50);
});

test("marks a drifted channel version as stale", () => {
  const inputs = archivedInputs(baseline);
  inputs.channels!.packages["@solana/kit"].latest = "8.7.1";
  const drifted = deriveReadiness(inputs);
  const stable = drifted.software.sdk.find(
    (row) => row.name === "@solana/kit" && row.channel === "stable",
  );
  expect(stable?.kind).toBe("stale");
  expect(stable?.note).toContain("historical");
});

test("treats a missing protocol map as unknown activation", () => {
  const missing = deriveReadiness({
    protocol: { ...protocol, proposals: [] },
  });
  expect(missing.network.capabilities).toEqual([]);
  expect(missing.adoption.measured[0]?.value).toBe("Unknown");
});

test("deduplicates retest reach by repository revision", () => {
  expect(readiness.blockers.memberships).toBeGreaterThan(
    readiness.blockers.revisions,
  );
  expect(readiness.blockers.revisions).toBeGreaterThan(0);
});

test("keeps 8 KiB, 12 KiB, signing, submission and confirmation separate", () => {
  const readiness = deriveReadiness(baselineJourneyInputs());
  expect(readiness.sizes.kib8.readers.denominator).toBe(
    readiness.readers.eligible,
  );
  expect(readiness.sizes.kib12.readers.numerator).toBe(1);
  expect(readiness.sizes.signing.numerator).toBe(0);
  expect(readiness.sizes.submission.kind).toBe("untested");
  expect(readiness.sizes.confirmation.defaultLookup.display).not.toBe(
    readiness.sizes.confirmation.historicalLookup.display,
  );
  expect(readiness.journeys[0]?.verified).toBeFalsy();
  expect(
    readiness.journeys[0].steps.find((step) => step.name === "Confirm")?.kind,
  ).toBe("untested");
  expect(readiness.journeys[1]?.firstBlocker).toContain("signing");
});

test("publishes the same claims in the versioned export", async ({
  request,
}) => {
  const response = await request.get("/readiness.json");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  const expected = readinessExport();
  expect(body.schemaVersion).toBe(1);
  expect(body.lead).toBe(expected.lead);
  expect(body.copy).toBe(readinessCopy());
  expect(body.software.stable).toEqual(expected.software.stable);
  expect(body.readers.verified).toEqual(expected.readers.verified);
  expect(body.adoption.unknown).toContain(
    "Mainnet post-quantum transaction share",
  );
});

test("leads with the index and distinguishes direct tests from eligible readers", async ({
  page,
}) => {
  await page.goto("/");
  const hero = page.locator(
    "main > #decision:first-of-type > .hero:first-child",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(hero.locator("h1#repository-index")).toHaveText(
    "Solana post-quantum readiness index",
  );
  await expect(hero.locator("#date")).toHaveText(
    "Scanned " + readiness.auditDate,
  );
  await expect(hero.locator("p")).toContainText(
    snapshot.repos.length + " Solana repositories",
  );
  await expect(hero.getByRole("link").first()).toHaveAttribute(
    "href",
    "#repositories",
  );
  await expect(hero.getByRole("link").nth(1)).toHaveAttribute(
    "href",
    "#software",
  );
  await expect(
    hero.getByRole("link", { name: "Readiness JSON" }),
  ).toHaveAttribute("href", "/readiness.json");
  await expect(hero.locator(".report-summary")).toContainText(
    readiness.readers.eligible + " eligible readers",
  );
  await expect(
    page.getByText(readerSummary(readiness.readers.success), { exact: true }),
  ).toHaveCount(1);
  await expect(page.locator("#software")).toContainText(
    readiness.readers.coverage.display + " eligible readers",
  );
  await expect(page.locator("#software")).toContainText(
    readiness.readers.verified.display + " passed V2",
  );
  await expect(page.locator("#decision")).toContainText(
    readiness.software.stable.display + " stable",
  );
  await expect(page.locator("#software")).toContainText(
    readiness.software.preview.display + " preview",
  );
  await expect(page.locator("#software")).toContainText(
    readiness.readers.noReader + " transaction rows have no reader",
  );
  await expect(page.locator("#journeys")).toContainText("Wallet signing");
  const saved = page.locator("#journeys details").first();
  await saved.locator("summary").click();
  const confirm = saved.getByRole("row", { name: /^Confirm / });
  await expect(confirm).toContainText("No direct test");
  await expect(confirm).toContainText("A new confirmation was not requested");
  await expect(page.locator("#adoption")).toContainText("Unknown");
  await expect(page.getByRole("heading", { name: /grade/i })).toHaveCount(0);
});

test("copies the same decision summary the export publishes", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Copy decision summary" }).click();
  await expect(page.locator("#decision").getByRole("status")).toHaveText(
    "Summary copied",
  );
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(readinessCopy());
});

test("keeps the decision dashboard usable on a narrow viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await expect(page.locator("#network")).toBeVisible();
  await page.getByRole("link", { name: "Tested software" }).focus();
  await expect(
    page.getByRole("link", { name: "Tested software" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#software")).toBeInViewport();
});

test("network and adoption tables scroll by keyboard before and after hydration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let delayed = 0;
  await page.route("**/_next/static/**/*.js", async (route) => {
    delayed++;
    await gate;
    await route.continue();
  });
  const tables = page.locator(
    "#network > .replay-table-wrap, #adoption > .replay-table-wrap",
  );
  const controls = page.locator(
    "#network > .table-controls, #adoption > .table-controls",
  );
  async function checkKeyboard() {
    await expect(tables).toHaveCount(2);
    for (const table of await tables.all()) {
      await expect(table).toBeVisible();
      await expect(table).toHaveAccessibleName(/left and right arrows/);
      expect(
        await table.evaluate((el) => el.scrollWidth > el.clientWidth),
      ).toBe(true);
      await table.evaluate((el) => {
        el.scrollLeft = 0;
      });
      await table.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(table).not.toBeFocused();
      await page.keyboard.press("Tab");
      await expect(table).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => table.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(0);
    }
  }
  async function checkFits() {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const table of await tables.all()) {
      await expect
        .poll(() =>
          table.evaluate(
            (el) => el.scrollWidth <= el.clientWidth && el.tabIndex === -1,
          ),
        )
        .toBe(true);
    }
    await expect(
      page.locator(
        '#decision details:not([open]) .replay-table-wrap[tabindex="0"]',
      ),
    ).toHaveCount(0);
  }
  try {
    await page.goto("/", { waitUntil: "commit" });
    await tables.last().waitFor();
    await page.evaluate(() => document.fonts.ready);
    expect(delayed).toBeGreaterThan(0);
    await expect(controls).toHaveCount(0);
    await checkKeyboard();
    await checkFits();
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(tables.last()).toHaveAttribute("tabindex", "0");
  } finally {
    release();
  }
  await expect(controls).toHaveCount(2);
  await checkKeyboard();
  await checkFits();
});

test("keeps passing reader pins separate from scanned revisions", () => {
  const readiness = deriveReadiness(archivedInputs(baseline));
  const explorer = readiness.readers.rows.find(
    (row) => row.repo === "solana-foundation/explorer",
  );
  const agave = readiness.readers.rows.find(
    (row) => row.repo === "apfitzge/agave",
  );
  expect(explorer?.testedSha).toBeTruthy();
  expect(agave?.testedRepo).toBe("blueshift-gg/agave-sdk");
  expect(agave?.testedSha).not.toBe(agave?.scannedSha);
  expect(explorer?.channel).toBe("source");
  expect(agave?.channel).toBe("source");
});

test("does not count dependency-only rows as direct tests", () => {
  const frozen = deriveReadiness(archivedInputs(baseline));
  expect(frozen.readers.indirect).toBeGreaterThan(0);
  for (const { readers } of [frozen, readiness]) {
    expect(readers.tested).toBe(readers.passed + readers.failed);
    expect(readers.rows.filter((row) => row.kind === "indirect")).toHaveLength(
      readers.indirect,
    );
    expect(readers.coverage.numerator).toBe(readers.tested);
    expect(readers.verified.numerator).toBe(readers.passed);
  }
});

test("treats missing software and client inputs as unknown or empty", () => {
  const missing = deriveReadiness({
    matrix: [],
    clients: {
      ...clients,
      clients: [],
      other: [],
      indexed_stake_pct: 0,
    },
  });
  expect(missing.software.stable.display).toBe("No data");
  expect(missing.software.preview.display).toBe("No data");
  expect(missing.network.validators.clients).toEqual([]);
  expect(missing.network.validators.versionsVerified).toBeFalsy();
});

test("keeps a partial wallet journey unverified", () => {
  const wallet = readiness.journeys.find((row) => row.id === "wallet-transfer");
  expect(wallet?.verified).toBeFalsy();
  expect(wallet?.steps.some((step) => step.kind === "untested")).toBeTruthy();
  expect(
    readiness.software.rpc.find((row) => row.operation === "submission")?.kind,
  ).toBe("untested");
});

test("keeps frozen project scores on the published snapshot", async ({
  request,
}) => {
  const feed = await (await request.get("/data.json")).json();
  expect(feed.avg_score).toBe(snapshot.avg_score);
  expect(feed.repos.map((row: { score: number }) => row.score)).toEqual(
    snapshot.repos.map((row) => row.score),
  );
  expect(feed.repos.map((row: { repo: string }) => row.repo)).toEqual(
    snapshot.repos.map((row) => row.repo),
  );
  const exported = await (await request.get("/readiness.json")).json();
  expect(exported.generatedAt).toBe(snapshot.generated_at);
  expect(exported.scoring.track1).toBe("50/20/10/20");
  expect(exported.provenance.refresh).toBe("Existing daily rescan only");
});

test("links report pages back to the same derived claims", async ({ page }) => {
  for (const path of [
    "/roadmap/",
    "/ecosystem/",
    "/transactions/",
    "/interop/",
    "/sync/",
    "/research/",
    "/developers/",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("link", { name: "Open the decision dashboard" }),
    ).toBeVisible();
  }
});

const baseline = "5d97407fbd6990bca68050bd3d28fdc18edbbd68";
const beforeChannels = [
  "b4c89356e149efb7c8de07834d358ccf9adb71c8",
  "d5969f0db4718b42c3ba1812109cf1d48e562d30",
];

function archiveReader(revision: string) {
  return function read<T>(path: string): T {
    return JSON.parse(
      execFileSync("git", ["show", revision + ":" + path], {
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
      }),
    );
  };
}

function baselineJourneyInputs() {
  const read = archiveReader(baseline);
  return {
    ...archivedInputs(baseline),
    rpc: read<ReadinessSources["rpc"]>("data/edgenet-version-ceiling.json"),
    statusHistory: read<ReadinessSources["statusHistory"]>(
      "data/edgenet-status-history.json",
    ),
    payment: read<ReadinessSources["payment"]>("data/payment.json"),
    replay: read<ReadinessSources["replay"]>("data/interop-payment.json"),
  };
}

function archivedInputs(revision: string) {
  const read = archiveReader(revision);
  const compat = read<ReadinessSources["compat"]>("compat/results.json");
  const wires = read<ReadinessSources["wires"]>("compat/wires.json");
  const boundaries = read<Parameters<typeof releaseMatrix>[2]>(
    "compat/boundaries.json",
  );
  const manifest = read<{ dependencies: Record<string, string> }>(
    "compat/js/package.json",
  );
  return {
    snapshot: read<ReadinessSources["snapshot"]>("data/scoreboard.json"),
    projects: read<ReadinessSources["projects"]>("compat/projects.json"),
    // The first two archives predate the channel registry. Never backfill them.
    channels: beforeChannels.includes(revision)
      ? null
      : read<typeof channels>("data/sdk-channels.json"),
    legacyWeb3: manifest.dependencies["web3js-v1"] ?? null,
    compat,
    wires,
    boundaries,
    matrix: releaseMatrix(compat, wires, boundaries),
  };
}

test("historical methodology change preserves reader identities and observations", () => {
  const [before, after] = beforeChannels.map((rev) =>
    deriveReadiness(archivedInputs(rev)),
  );
  for (const model of [before, after]) {
    expect(model.provenance.channelsObservedAt).toBeNull();
    expect(model.software.stable.display).toBe("No data");
    expect(
      model.readers.rows.find((row) => row.repo === "anza-xyz/kit")?.kind,
    ).toBe("stale");
  }
  expect(
    [before, after].map((model) => [
      model.readers.eligible,
      model.scoring.average,
      model.readers.rows.reduce((sum, row) => sum + row.score, 0),
    ]),
  ).toEqual([
    [115, 28.3, 3260],
    [115, 28.5, 3280],
  ]);
  const prior = new Map(before.readers.rows.map((row) => [row.repo, row]));
  const movements = after.readers.rows.filter(
    (row) => row.score !== prior.get(row.repo)?.score,
  );
  expect(movements).toHaveLength(4);
  expect(prior.get("solana-foundation/explorer")?.testedSha).toBe(
    "0af6482b7c70defde8d6a2aca190ccc4def98731",
  );
  for (const row of after.readers.rows) {
    const original = prior.get(row.repo)!;
    expect(row).toEqual({ ...original, score: row.score });
    expect([0, 5]).toContain(row.score - original.score);
  }
});

test("the two 113-project cohorts overlap only on dependency evidence", () => {
  const inputs = archivedInputs(baseline);
  const frozen = inputs.snapshot;
  const { readers } = deriveReadiness(inputs);
  const transactions = frozen.repos.filter((row) => !row.source_only);
  const dependency = transactions
    .filter((row) => row.library_test)
    .map((row) => row.repo);
  const noTest = transactions
    .filter((row) => row.runtime_status === "UNTESTED")
    .map((row) => row.repo);
  const blocked = transactions
    .filter(
      (row) =>
        !row.no_reader && (row.runtime_status === "FAILED" || row.library_test),
    )
    .map((row) => row.repo);
  expect(readers.withoutTest.members).toEqual(noTest);
  expect(readers.blocked.members).toEqual(blocked);
  expect(readers.withoutTest.display).toBe("113 of 165");
  expect(readers.blocked.display).toBe("113 of 115");
  expect(noTest.filter((id) => blocked.includes(id))).toEqual(dependency);
  expect(new Set([...noTest, ...blocked]).size).toBe(163);
  expect(readers.excluded).toHaveLength(135);

  // Simulate a later refresh, with a matching new source pin but a changed Kit tag.
  const next = structuredClone(inputs);
  const pin = next.projects["solana-foundation/explorer"];
  pin.commit = "12345678" + "a".repeat(32);
  pin.version = "12345678";
  next.snapshot.repos.find(
    (row) => row.repo === "solana-foundation/explorer",
  )!.runtime_evidence!.version = pin.version;
  next.channels!.packages["@solana/kit"].latest = "9.0.0";
  const updated = deriveReadiness(next);
  expect(
    updated.readers.rows.find(
      (row) => row.repo === "solana-foundation/explorer",
    )?.testedSha,
  ).toBe(pin.commit);
  expect(updated.readers.blocked.members).not.toContain("anza-xyz/kit");
  expect(updated.readers.withoutTest.members).toContain("anza-xyz/kit");
  const replayed = deriveReadiness(archivedInputs(baseline));
  expect(replayed.readers).toEqual(readers);
  expect(
    replayed.readers.rows.find(
      (row) => row.repo === "solana-foundation/explorer",
    )?.testedSha,
  ).toBe("c3a7400e0a9d3929380c357063af2f53411d805e");
});

test("missing and stale observations cannot earn direct coverage", () => {
  const inputs = archivedInputs(baseline);
  const readiness = deriveReadiness(inputs);
  const missing = structuredClone(inputs.snapshot);
  const first = missing.repos.find((row) => row.runtime_status === "PASSED")!;
  delete first.runtime_evidence;
  const result = deriveReadiness({ ...inputs, snapshot: missing });
  expect(result.readers.tested).toBe(readiness.readers.tested - 1);
  expect(result.readers.rows.find((row) => row.repo === first.repo)?.kind).toBe(
    "untested",
  );
  const stale = deriveReadiness({
    ...inputs,
    wires: inputs.wires.filter((row) => row.format !== "v2"),
  });
  expect(stale.readers.stale).toBe(readiness.readers.tested);
  expect(stale.readers.success.display).toBe("No data");
  expect(stale.readers.rows[0].testedAt).toBe(
    readiness.readers.rows[0].testedAt,
  );
  const drift = structuredClone(inputs.channels!);
  drift.packages["@solana/kit"].latest = "9.0.0";
  const changed = deriveReadiness({ ...inputs, channels: drift });
  expect(changed.software.stable.denominator).toBe(
    readiness.software.stable.denominator - 1,
  );
  expect(changed.software.preview).toEqual(readiness.software.preview);
  expect(
    changed.readers.rows.find((row) => row.repo === "anza-xyz/kit")?.kind,
  ).toBe("stale");
  expect(
    deriveReadiness({
      ...inputs,
      matrix: inputs.matrix.map((row) => ({
        ...row,
        v2: { ...row.v2, complete: false },
      })),
    }).software.stable.display,
  ).toBe("No data");
});

test("a stale Kit release leaves direct coverage and stable builds only once", () => {
  const inputs = archivedInputs(baseline);
  const fresh = deriveReadiness(inputs);
  const kit = inputs.channels!.packages["@solana/kit"];
  expect(kit.latest).toBe("8.7.0");
  kit.latest = "8.7.1";
  const drift = deriveReadiness(inputs);

  const direct = (model: typeof fresh) =>
    model.readers.rows
      .filter((row) => row.kind.startsWith("direct_"))
      .map((row) => row.repo);
  const stale = (model: typeof fresh) =>
    model.readers.rows
      .filter((row) => row.kind === "stale")
      .map((row) => row.repo);
  const stable = (model: typeof fresh) =>
    model.software.sdk
      .filter(
        (row) => row.channel === "stable" && row.kind.startsWith("direct_"),
      )
      .map((row) => [row.name, row.version]);

  expect(direct(fresh)).toContain("anza-xyz/kit");
  expect(direct(drift)).toEqual(
    direct(fresh).filter((repo) => repo !== "anza-xyz/kit"),
  );
  expect(stale(drift)).toEqual(["anza-xyz/kit"]);
  expect(drift.readers.coverage).toEqual(rate(51, 115));
  expect(stable(fresh)).toContainEqual(["@solana/kit", "8.7.0"]);
  expect(stable(drift)).toEqual(
    stable(fresh).filter(([name]) => name !== "@solana/kit"),
  );
  expect(drift.software.stable).toEqual(rate(0, 2));
  expect(drift.software.preview).toEqual(fresh.software.preview);

  kit.latest = "9.0.0";
  const again = deriveReadiness(inputs);
  expect(again.readers).toEqual(drift.readers);
  expect(again.software).toEqual(drift.software);

  const noV2 = deriveReadiness({
    ...inputs,
    wires: inputs.wires.filter((row) => row.format !== "v2"),
  });
  expect(direct(noV2)).toEqual([]);
  expect(stale(noV2)).toEqual(direct(fresh));
  expect(noV2.readers.stale).toBe(52);
  expect(noV2.readers.stale - drift.readers.stale).toBe(51);
  expect(noV2.readers.success).toEqual(rate(0, 0));
});

test("a missing lookup is neither a failed transfer nor a fresh confirmation", () => {
  const inputs = baselineJourneyInputs();
  const empty = inputs.statusHistory;
  empty.statusHistory.default = [];
  const model = deriveReadiness(inputs);
  expect(model.sizes.confirmation.defaultLookup.display).toBe("No data");
  for (const operation of ["confirmation", "default lookup", "submission"])
    expect(
      model.software.rpc.find((row) => row.operation === operation)?.kind,
    ).toBe("untested");
  empty.genesis = "other";
  expect(
    deriveReadiness(inputs).software.rpc.find(
      (row) => row.operation === "historical lookup",
    )?.kind,
  ).toBe("stale");
  expect(
    model.readers.rows.find((row) => row.repo === "apfitzge/agave")?.kib12,
  ).toBe("untested");
  expect(model.sizes.signing.denominator).toBe(model.readers.eligible);
  const duplicate = structuredClone(retestQueue);
  duplicate[0].projects.push(duplicate[0].projects[0]);
  expect(deriveReadiness({ retestQueue: duplicate }).blockers).toEqual(
    readiness.blockers,
  );
});

test("both published indexes preserve score, grade, revision and canonical position", async ({
  request,
}) => {
  for (const [path, source] of [
    ["/data.json", snapshot],
    ["/constellation.json", constellation],
  ] as const) {
    const feed = await (await request.get(path)).json();
    const identity = ({
      repo,
      score,
      grade,
      head_sha,
    }: {
      repo: string;
      score: number;
      grade: string;
      head_sha: string;
    }) => [repo, score, grade, head_sha];
    expect(feed.repos.map(identity)).toEqual(source.repos.map(identity));
    expect(feed.avg_score).toEqual(source.avg_score);
  }
  expect(await (await request.get("/readiness.json")).json()).toEqual(
    JSON.parse(JSON.stringify(readinessExport())),
  );
});

test("keyboard search presents each linked decision and restores its destination", async ({
  page,
}) => {
  await page.goto("/?from=search");
  for (const [section, topic] of Object.entries(decisionTopics())) {
    await page.getByRole("button", { name: "Search SolPQ" }).click();
    const input = page.getByRole("combobox", { name: "Search SolPQ" });
    await input.fill(topic.title);
    const option = page.getByRole("option").filter({ hasText: topic.title });
    await expect(option).toContainText(topic.detail);
    await input.press("Enter");
    await expect(page).toHaveURL("/?from=search#" + section);
    await expect(page.locator("#" + section)).toBeFocused();
    await expect(page.locator("#" + section)).toBeInViewport();
  }
});

test("disclosures and manual copy work with enlarged text on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await page.goto("/");
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await page.getByRole("button", { name: "Copy decision summary" }).click();
  const field = page.getByRole("textbox", {
    name: "Select and copy the decision summary",
  });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(readinessCopy());
  await page.getByRole("button", { name: "Close summary" }).click();
  for (const summary of await page.locator("#decision summary").all()) {
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(summary.locator("..")).toHaveAttribute("open", "");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  }
});

test("the inclusive 30-day cutoff applies to readers, size probes and SDK releases", () => {
  const inputs = archivedInputs(baseline);
  const asOf = Date.parse(inputs.channels!.observedAt);
  const start = asOf - 30 * 86400000;
  const reader = inputs.snapshot.repos.find(
    (row) => row.repo === "solana-foundation/explorer",
  )!.runtime_evidence!;
  const sdk = inputs.matrix.find(
    (row) => row.sdk === "@solana/kit" && row.channel === "preview",
  )!;
  for (const [stamp, kind] of [
    [new Date(start).toISOString(), "direct_pass"],
    [new Date(asOf).toISOString(), "direct_pass"],
    [new Date(start - 1).toISOString(), "stale"],
    [new Date(asOf + 1).toISOString(), "untested"],
    ["invalid", "untested"],
    ["", "untested"],
  ] as const) {
    reader.tested_at = sdk.testedAt = stamp;
    const model = deriveReadiness(inputs);
    const exported = readinessExport(model);
    expect(
      exported.readers.rows.find(
        (row) => row.repo === "solana-foundation/explorer",
      )?.kind,
    ).toBe(kind);
    expect(
      exported.software.sdk.find(
        (row) => row.version === sdk.version && row.name === sdk.sdk,
      )?.kind,
    ).toBe(kind);
    const valid = kind === "direct_pass";
    expect(exported.readers.verified).toEqual(rate(valid ? 2 : 1, 115));
    expect(exported.readers.coverage).toEqual(rate(valid ? 52 : 51, 115));
    expect(exported.software.preview).toEqual(valid ? rate(2, 2) : rate(1, 1));
    expect(exported.sizes.kib12.readers.numerator).toBe(valid ? 1 : 0);
    expect(exported.copy).toContain(
      "Verified share " + exported.readers.verified.display,
    );
    expect(decisionTopics(model).software.detail).toContain(
      exported.software.preview.display + " preview",
    );
  }
  reader.tested_at = new Date(asOf).toISOString();
  reader.size_probes!.tested_at = new Date(start - 1).toISOString();
  expect(deriveReadiness(inputs).sizes.kib12.readers.numerator).toBe(0);
});

test("missing registry, package or release tag cannot silently validate a build", () => {
  const inputs = archivedInputs(baseline);
  const registry = inputs.channels!;
  for (const channels of [
    null,
    { ...registry, packages: {} },
    { ...registry, packages: { "@solana/kit": {} } },
    { ...registry, observedAt: "2000-01-01T00:00:00Z" },
  ]) {
    const model = deriveReadiness({ ...inputs, channels });
    expect(
      model.readers.rows.find((row) => row.repo === "anza-xyz/kit")?.kind,
    ).toBe("stale");
    expect(
      model.software.sdk
        .filter((row) => row.name === "@solana/kit")
        .map((row) => row.kind),
    ).toEqual(["stale", "stale"]);
    expect(model.software.stable).toEqual(rate(0, 0));
    expect(model.software.preview).toEqual(rate(0, 0));
    expect(model.readers.verified).toEqual(rate(2, 115));
    expect(model.readers.tested).toBe(49);
    expect(
      model.readers.rows
        .filter((row) => row.kind === "stale")
        .map((row) => row.repo)
        .sort(),
    ).toEqual([
      "anza-xyz/kit",
      "solana-foundation/solana-web3.js",
      "solayer-labs/solayer-cli",
    ]);
    expect(
      model.readers.excluded.every((row) => row.kind === "inapplicable"),
    ).toBe(true);
  }
  const legacy = deriveReadiness({ ...inputs, legacyWeb3: null });
  expect(
    legacy.readers.rows.find((row) => row.repo === "solayer-labs/solayer-cli")
      ?.kind,
  ).toBe("direct_fail");
  const projects = structuredClone(inputs.projects);
  Reflect.deleteProperty(projects, "solayer-labs/solayer-cli");
  expect(
    deriveReadiness({ ...inputs, projects }).readers.rows.find(
      (row) => row.repo === "solayer-labs/solayer-cli",
    )?.kind,
  ).toBe("stale");
  expect(legacy.software.stable).toEqual(rate(0, 2));
  expect(
    legacy.software.sdk.find((row) => row.version === "1.99.0")?.kind,
  ).toBe("stale");
});

test("selective dates belong only to replaced parser and wallet fixtures", () => {
  const inputs = archivedInputs(baseline);
  const saved = inputs.compat;
  saved.tested_at = "2000-01-01T00:00:00Z";
  const stamp = inputs.snapshot.generated_at;
  const parser = saved.tests.filter(
    (row) => row.sdk === "agave-transaction-view",
  );
  const reads = saved.wallets.filter(
    (row) =>
      row.sdk === "@phantom/parsers" &&
      row.check === "reads signed transaction",
  );
  for (const row of [...parser, ...reads])
    Object.assign(row, { tested_at: stamp });
  const result = readinessExport(deriveReadiness(inputs));
  expect(
    result.software.sdk.find((row) => row.name === "agave-transaction-view"),
  ).toMatchObject({ testedAt: stamp, kind: "direct_fail" });
  expect(
    result.software.wallets.find(
      (row) => row.name === "@phantom/parsers" && row.operation === "read V2",
    ),
  ).toMatchObject({ testedAt: stamp, kind: "direct_fail" });
  expect(
    result.software.wallets.find((row) => row.operation === "forwards bytes"),
  ).toMatchObject({ testedAt: saved.tested_at, kind: "stale" });
  Object.assign(
    reads.find((row) => row.subject.startsWith("v2 "))!,
    { tested_at: saved.tested_at },
  );
  expect(
    deriveReadiness(inputs).software.wallets.find(
      (row) => row.name === "@phantom/parsers" && row.operation === "read V2",
    )?.kind,
  ).toBe("stale");
});

test("overview, build dates and RPC evidence agree with the machine projection", async ({
  page,
  request,
}) => {
  const model = (await (
    await request.get("/readiness.json")
  ).json()) as ReturnType<typeof readinessExport>;
  await page.goto("/");
  await expect(page.locator(".hero")).toContainText(
    readerSummary(model.readers.success),
  );
  await expect(page.locator("#software")).toContainText(
    model.provenance.freshness.maxAgeDays + " days",
  );
  await page
    .getByText("Inspect SDK, wallet, app and RPC results", { exact: true })
    .click();
  for (const build of [...model.software.sdk, ...model.software.wallets]) {
    const row = page
      .locator("#software tr")
      .filter({
        has: page.getByRole("link", {
          name: build.name + " · " + build.version,
          exact: true,
        }),
      })
      .filter({
        has: page.getByRole("cell", { name: build.operation, exact: true }),
      });
    await expect(row).toHaveCount(1);
    await expect(row.locator("td:nth-child(3) div")).toHaveText(
      build.testedAt?.slice(0, 10) ?? "No test",
    );
  }
  const read = model.software.rpc.find((row) => row.operation === "read")!;
  expect(read.href).toBe("/interop/#squads-reader");
  const link = page.getByRole("link", {
    name: /Edgenet RPC · maxSupportedTransactionVersion 2/,
  });
  await expect(link).toHaveAttribute("href", read.href);
  await link.click();
  await expect(page).toHaveURL(read.href);
  const target = page.locator("#squads-reader");
  await expect(target).toBeInViewport();
  await expect(
    target.getByRole("heading", { name: "Edgenet lookup check" }),
  ).toBeVisible();
  await expect(target).toContainText(rpc.slot.toLocaleString("en-US"));
  await expect(target).toContainText(
    read.passed + "/" + read.total + " with V2",
  );
});

test("an absent or replaced pin cannot validate an old source pass", () => {
  for (const name of [
    "solana-foundation/explorer",
    "apfitzge/agave",
  ] as const) {
    const inputs = archivedInputs(baseline);
    Reflect.deleteProperty(inputs.projects, name);
    const model = deriveReadiness(inputs);
    expect(model.readers.rows.find((row) => row.repo === name)).toMatchObject({
      kind: "stale",
      testedSha: null,
      testedRepo: null,
    });
    expect(model.readers.verified).toEqual(rate(1, 115));
    expect(model.provenance.readerPins.map((row) => row.repo)).not.toContain(
      name,
    );
    const original = inputs.snapshot.repos.find((row) => row.repo === name)!;
    expect(() => readerSource(original, inputs.projects)).toThrow(
      "Missing matching reader commit",
    );
  }
  const drift = archivedInputs(baseline);
  drift.projects["solana-foundation/explorer"].commit = "f".repeat(40);
  expect(deriveReadiness(drift).readers.verified).toEqual(rate(1, 115));
});

test("one invalid SDK fixture cannot hide behind an older valid timestamp", () => {
  const inputs = archivedInputs(baseline);
  for (const stamp of [
    "invalid",
    "2099-01-01T00:00:00Z",
    "2000-01-01T00:00:00Z",
    inputs.snapshot.generated_at,
  ]) {
    const saved = structuredClone(inputs.compat);
    const fixture = saved.tests.find(
      (row) =>
        row.sdk === "@solana/kit" && row.version.includes("experimental"),
    )!;
    Object.assign(fixture, { tested_at: stamp });
    const result = deriveReadiness({
      ...inputs,
      compat: saved,
      matrix: releaseMatrix(saved, inputs.wires, inputs.boundaries),
    });
    const kit = result.software.sdk.find(
      (row) => row.name === fixture.sdk && row.version === fixture.version,
    )!;
    expect(kit.kind).toBe(
      stamp === inputs.snapshot.generated_at
        ? "direct_pass"
        : stamp.startsWith("2000")
          ? "stale"
          : "untested",
    );
    expect(result.software.preview).toEqual(
      stamp === inputs.snapshot.generated_at ? rate(2, 2) : rate(1, 1),
    );
  }
});
