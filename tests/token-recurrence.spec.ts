import { test, expect } from "@playwright/test";
import type report from "../replay/laserstream/token-recurrence.json";

test("the two signer replays use distinct blocks and show all group denominators", async ({
  page,
  request,
}) => {
  const d: typeof report = await (
    await request.get("/token-recurrence.json")
  ).json();
  expect(
    new Set(
      [...d.pairs, ...d.priorPairs].flatMap((p) => [p.top.slot, p.peer.slot]),
    ).size,
  ).toBe(40);
  expect(d.earlier.lastSlot + 1).toBe(d.later.firstSlot);
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/research/#token-recurrence");
  const panel = page.locator("#token-recurrence");
  await expect(panel).toContainText("355 of 365");
  await expect(panel).toContainText("7 signers · 0");
  await panel.getByText("Inspect all four groups").click();
  for (const group of [
    d.earlier.top,
    d.earlier.peer,
    d.later.top,
    d.later.peer,
  ]) {
    await expect(panel).toContainText(
      group.over12288 +
        " of " +
        group.measured.toLocaleString("en-US") +
        " · " +
        group.successfulOver12288 +
        " originally succeeded",
    );
  }
  await panel
    .getByText("How many PQ signers fit if every signer stays?")
    .click();
  const placement = await (await request.get("/token-placement.json")).json();
  expect(placement.total.transactions).toBe(
    d.earlier.top.over12288 +
      d.earlier.peer.over12288 +
      d.later.top.over12288 +
      d.later.peer.over12288,
  );
  await expect(panel.getByText(/549 fit at most 1 PQ signer/)).toBeVisible();
  await expect(panel.getByText(/556 fit at most 3 PQ signers/)).toBeVisible();
  await expect(panel.getByText(/539 of 571/)).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
