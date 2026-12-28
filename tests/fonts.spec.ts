import { expect, test } from "@playwright/test";

for (const path of ["/", "/developers/", "/research/", "/transactions/"])
  test(`${path} keeps its layout when the fonts arrive late`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const w = window as unknown as { shift: number };
      w.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          w.shift += (entry as unknown as { value: number }).value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const delayed = new Set<string>();
    await page.route("**/*.woff2", async (route) => {
      delayed.add(route.request().url());
      await new Promise((done) => setTimeout(done, 700));
      await route.continue();
    });
    await page.goto(path);
    // A request alone can be a 503. Wait for the two preloaded fonts to
    // finish, then give any swap and its layout-shift entry time to render.
    const fonts = await page
      .locator('link[rel="preload"][as="font"]')
      .evaluateAll((links) =>
        links.map((link) => (link as HTMLLinkElement).href),
      );
    expect(new Set(fonts).size).toBe(2);
    await page.waitForFunction(
      (urls) =>
        urls.every(
          (url) => performance.getEntriesByName(url, "resource").length,
        ),
      fonts,
    );
    for (const url of fonts) expect(delayed).toContain(url);
    const statuses = await page.evaluate(async (urls) => {
      await document.fonts.ready;
      await new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      );
      return urls.map((url) => {
        const [resource] = performance.getEntriesByName(url, "resource");
        return (resource as PerformanceResourceTiming).responseStatus;
      });
    }, fonts);
    expect(statuses).toEqual([200, 200]);
    expect(
      await page.evaluate(() => (window as unknown as { shift: number }).shift),
    ).toBeLessThan(0.02);
  });

test("uses the site fonts on the second page", async ({ page }) => {
  await page.goto("/developers/");
  await page.evaluate(() => document.fonts.ready);
  await page.goto("/research/");
  const client = await page.context().newCDPSession(page);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  for (const [selector, expected] of [
    ["h1", /^Geist$/],
    [".summary-row b", /^Geist Mono$/],
  ] as const) {
    const { nodeId } = await client.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector,
    });
    const { fonts } = await client.send("CSS.getPlatformFontsForNode", {
      nodeId,
    });
    expect(fonts.map((font) => font.familyName).join()).toMatch(expected);
  }
});
