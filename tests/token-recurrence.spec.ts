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
  await panel.locator("summary").click();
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
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
