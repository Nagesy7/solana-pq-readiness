import { createHash } from "node:crypto";
import payment from "../data/payment.json";
import { expect, test } from "@playwright/test";
import { readiness } from "../lib/readiness";

test.describe("SolPQ interoperability evidence", () => {
  test("publishes the dated reader checks separately from the dependency inventory", async ({
    page,
    request,
  }) => {
    const body = await (await request.get("/interop.json")).json();
    const evidence = body.directReaders;
    expect(evidence.observedAt).toBe("2026-12-28");
    expect(evidence.isolated).toHaveLength(38);
    expect(evidence.partial).toHaveLength(10);
    expect(evidence.blocked).toHaveLength(15);
    expect(evidence.additions).toHaveLength(2);
    expect(evidence.additionalChecks).toHaveLength(3);

    await page.setViewportSize({ width: 320, height: 820 });
    await page.goto(evidence.href);
    const section = page.getByRole("region", {
      name: "Scoped transaction reader checks",
    });
    await expect(section).toContainText(
      `The index counts ${readiness.readers.tested} direct tests`,
    );
    await expect(section).toContainText(
      `The inventory now lists ${body.dependencies.length} projects`,
    );
    await expect(section).toContainText(
      "149 of 156 observations stopped in parsing and 7 stopped at size guards",
    );
    const isolated = section
      .locator("summary")
      .getByText("Isolated readers · 38");
    await isolated.focus();
    await isolated.press("Enter");
    const okx = section.locator("summary").getByText("okx/go-wallet-sdk");
    await okx.focus();
    await okx.press("Enter");
    const okxDetails = okx.locator("..");
    await expect(okxDetails).toContainText("Write changed bytes");
    await expect(okxDetails.getByRole("link")).toHaveAttribute(
      "href",
      /github\.com\/okx\/go-wallet-sdk\/blob\/[0-9a-f]{40}\/.+#L209/,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });

  test("publishes a versioned replay, matrix, graph, and deployment record", async ({
    request,
  }) => {
    const response = await request.get("/interop.json");
    expect(response.ok()).toBeTruthy();
    const body = await response.json();

    expect(body.schemaVersion).toBe(1);
    expect(body.scenario).toMatchObject({
      schemaVersion: 1,
      scenario: "edgenet.system-transfer.v1",
      mode: "offline-replay",
    });
    expect(body.receipt).toBe("/payment.json");
    expect(body.scenario.readers).toHaveLength(3);
    expect(body.matrix.length).toBeGreaterThanOrEqual(2);
    expect(
      body.matrix.every(
        (row: { controls: { total: number } }) => row.controls.total > 0,
      ),
    ).toBeTruthy();
    expect(body.dependencies.length).toBeGreaterThan(0);
    expect(
      body.dependencies.every((edge: { status: string }) =>
        [
          "single",
          "multiple",
          "go_requirement",
          "unresolved",
          "stale",
        ].includes(edge.status),
      ),
    ).toBeTruthy();
    expect(body.deployment).toMatchObject({ cluster: expect.any(String) });
    expect(body.retests).toMatch(/actions\/workflows\/interop-retest\.yml$/);
  });

  test("replays the saved payment from the interop page", async ({ page }) => {
    await page.goto("/interop/");
    const section = page.locator("#payment-readers");
    await expect(section).toBeVisible();
    await expect(section).toContainText(/Edgenet|900[, ]?880/);
    const replay = section.getByRole("button", { name: /Replay payment/i });
    await expect(replay).toBeVisible();
    await replay.click();
    await expect(section.getByRole("status")).toContainText(/passed/i);
    await expect(
      section.getByRole("link", { name: /saved receipt/i }),
    ).toHaveAttribute("href", "/payment.json");
  });

  test("deep-links to a dependency and filters it by project search", async ({
    page,
  }) => {
    await page.goto("/interop/?repo=lifinance%2Fsdk#resolved-dependencies");
    const section = page.locator("#resolved-dependencies");
    await expect(section).toBeVisible();
    const search = section.getByRole("searchbox", { name: /Search projects/i });
    await expect(section.locator("button[aria-pressed=true]")).toHaveText(
      "lifinance/sdk",
    );
    await expect(
      section.getByRole("link", { name: /pnpm-lock/ }),
    ).toHaveAttribute("href", /^https:.*lifinance.*blob.*pnpm-lock.yaml$/);
    await expect(section).toContainText(/LI\.FI|lifinance\/sdk/i);

    await search.fill("does-not-exist");
    await expect(section).toContainText(/No matching|no projects/i);
    await expect(
      section.getByRole("button", { name: /Reset filters/i }),
    ).toBeVisible();
    await section.getByRole("button", { name: /Reset filters/i }).click();
    await expect(search).toHaveValue("");
    await expect(
      section.locator("button[aria-pressed=true]").first(),
    ).toBeVisible();
  });

  test("keeps the dependency graph inside a phone viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/interop/");
    for (const id of [
      "payment-readers",
      "release-matrix",
      "resolved-dependencies",
      "validators",
      "release-retests",
    ]) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
  });
});

test("downstream readers distinguish forwarding from parsing and expand on mobile", async ({
  page,
  request,
}) => {
  const response = await request.get("/interop.json");
  const { downstream, downstreamPayment } = await response.json();
  expect(downstreamPayment.wireSha256).toBe(
    createHash("sha256")
      .update(Buffer.from(payment.wire, "base64"))
      .digest("hex"),
  );
  expect(downstreamPayment.slot).toBe(payment.slot);
  const outcomes = downstreamPayment.observations;
  expect(
    outcomes.filter((r: { result: string }) => r.result === "unchanged"),
  ).toEqual([
    expect.objectContaining({
      name: "@phantom/parsers",
      operation: "forwards bytes",
    }),
  ]);
  expect(
    outcomes.every((r: { result: string }) =>
      ["cannot read", "not supported", "returns null", "unchanged"].includes(
        r.result,
      ),
    ),
  ).toBe(true);
  expect(downstream).toHaveLength(4);
  const readers = downstream.flatMap(
    (layer: { readers: unknown[] }) => layer.readers,
  );
  expect(new Set(readers.map((r: { probe: string }) => r.probe)).size).toBe(10);
  const aliases: Record<string, string> = {
    "@solana/wallet-standard-wallet-adapter-base": "Wallet Standard adapter",
    "helius-labs/helius-sdk": "Helius SDK",
    "jito-labs/shredstream-proxy": "ShredStream · solana-entry",
    "solana-go": "Firehose · solana-go",
  };
  type Identity = { probe: string; version: string; name: string };
  const identity = (row: Identity) =>
    [row.probe, row.name, row.version].join("|");
  const actual = outcomes.map((row: Identity & { operation: string }) => {
    const name =
      row.operation === "read"
        ? (aliases[row.name] ?? row.name)
        : row.operation === "forwards bytes"
          ? row.name + " · forward"
          : row.operation.startsWith("reads signed transaction")
            ? row.name + " · read"
            : "unknown";
    return identity({ ...row, name });
  });
  expect(actual.sort()).toEqual(readers.map(identity).sort());
  for (const reader of readers) {
    expect(reader.fixtures.map((f: { format: string }) => f.format)).toEqual([
      "legacy",
      "v0",
      "v1",
      "v2",
      "v2",
      "v2",
      "v2",
    ]);
  }
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/interop/#downstream");
  const panel = page.locator("#downstream");
  const forward = panel
    .locator("details details")
    .filter({ hasText: "@phantom/parsers · forward" });
  await forward.locator("summary").click();
  await expect(forward.locator("time")).toHaveCount(7);
  await expect(
    forward.getByText("unchanged", { exact: true }).first(),
  ).toBeVisible();
  const parsing = panel
    .locator("details details")
    .filter({ hasText: "@phantom/parsers · read" });
  await parsing.locator("summary").click();
  await expect(
    parsing.getByText("returns null", { exact: true }).first(),
  ).toBeVisible();
  await panel
    .locator("summary")
    .filter({ hasText: "Validator parsers" })
    .click();
  await expect(
    panel.locator("summary").filter({ hasText: /^Firedancer/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("wallet and RPC checks distinguish offline and live evidence", async ({
  page,
  request,
}) => {
  const data = await (await request.get("/interop.json")).json();
  expect(data.nonceReader).toEqual(
    await (await request.get("/nonce-reader.json")).json(),
  );
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/interop/#interop-checks");
  const section = page.locator("#interop-checks");
  const rows = section.getByRole("article");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("0/4 → 4/4");
  await expect(rows.nth(1)).toContainText(
    data.nonceReader.wallet.bytes.toLocaleString("en-US"),
  );
  await expect(rows.nth(1)).toContainText("4/4 checks");
  await expect(rows.nth(1)).toContainText("4,062 B");
  await expect(rows.nth(1)).toContainText("7,731 B");
  await expect(rows.nth(2)).toContainText("0 → 3");
  await expect(rows.nth(3)).toContainText("4/8");
  expect(await section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("keeps dated experimental source separate from tested releases", async ({
  page,
}) => {
  const { experimentalBranches } = await (
    await page.request.get("/interop.json")
  ).json();
  await page.goto("/interop/#experimental-branches");
  const section = page.locator("#experimental-branches");
  await expect(section).toContainText("scores are unchanged");
  expect(
    experimentalBranches.map((item: { branch: string }) => item.branch),
  ).toEqual(expect.arrayContaining(["experimental/pq", "feat/pq-mpp-session"]));
  for (const item of experimentalBranches) {
    expect(item.status).toBe("experimental-source");
    expect(item).not.toHaveProperty("score");
    expect(item.sha).toMatch(/^[a-f0-9]{40}$/);
    const article = section.locator("article").filter({ hasText: item.branch });
    await expect(article.locator("time")).toHaveAttribute(
      "datetime",
      item.observedAt,
    );
    await expect(
      article.getByText("Default branch", { exact: false }),
    ).toHaveAttribute(
      "href",
      "https://github.com/" + item.repo + "/tree/" + item.defaultSha,
    );
    if (item.comparisonSha) {
      await expect(article.getByText(item.releaseCompared)).toHaveAttribute(
        "href",
        "https://github.com/" + item.repo + "/tree/" + item.comparisonSha,
      );
    }
    for (const evidence of item.evidence) {
      await expect(
        article.locator(
          `a[href="https://github.com/${item.repo}/blob/${item.sha}/${evidence.path}#L${evidence.line}"]`,
        ),
      ).toHaveCount(1);
    }
    const report = await page.request.get(
      "/repositories/" + item.repo.toLowerCase() + "/",
    );
    expect(await report.text()).toContain(
      "/interop/#branch-" + item.repo.replace("/", "_"),
    );
  }
});

test("finds branch evidence by name, distinguishes unavailable packages and works on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/interop/");
  await expect(
    page.locator('a[href="#experimental-branches"]').first(),
  ).toBeAttached();
  const dialog = page.getByRole("dialog", { name: "Search SolPQ" });
  for (const [query, id] of [
    ["experimental branches", "experimental-branches"],
    ["experimental/pq", "branch-solana-foundation_solana-web3.js"],
    ["web3.js ML-DSA-44", "branch-solana-foundation_solana-web3.js"],
    ["feat/pq-mpp-session", "branch-solana-foundation_pay-kit"],
    ["feat/post-quantum-authorities", "branch-anagrambuild_swig-wallet"],
    ["feat/simd-0759-v2-transactions", "branch-sava-software_sava"],
    ["df-28835-v2-read-compat", "branch-smartcontractkit_chainlink-solana"],
    ["feat/pq-ml-dsa-vouchers", "branch-solana-foundation_payment-channels"],
  ]) {
    await page.getByRole("button", { name: "Search SolPQ" }).click();
    await dialog.getByRole("combobox").fill(query);
    await expect(dialog.getByRole("option").first()).toBeVisible();
    await dialog.getByRole("combobox").press("Enter");
    await expect(dialog).not.toBeVisible();
    await expect(page).toHaveURL("/interop/#" + id);
    await expect(page.locator(`[id="${id}"]`)).toBeFocused();
  }
  const card = page.locator("#branch-solana-foundation_payment-channels");
  await expect(card).toContainText("No GitHub release found");
  await card.locator("summary").click();
  await expect(card.locator("details")).toContainText(
    "@payment-channels/client",
  );
  await expect(card.locator("details li")).toHaveCount(3);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
