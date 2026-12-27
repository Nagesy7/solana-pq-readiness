import { expect, test } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import type axe from "axe-core";
import { redirects } from "../vercel.json";
import snapshot from "../data/scoreboard.json";
import { origin, reportPath } from "../lib/site";

const output = readdirSync("out", { recursive: true, encoding: "utf8" });
const errors = ["/404/", "/404.html", "/_not-found/"];
const routes = output
  .filter((f) => f.endsWith(".html"))
  .map((f) => "/" + f.replace(/index\.html$/, ""))
  .sort();
test("sitemap covers every exported page except the identical error documents", () => {
  const urls = [
    ...readFileSync("out/sitemap.xml", "utf8").matchAll(/<loc>(.*?)<\/loc>/g),
  ]
    .map((m) => m[1])
    .sort();
  const pages = routes.filter((r) => !errors.includes(r));
  expect(urls).toEqual(pages.map((r) => origin + r));
  expect(pages.filter((r) => r.startsWith("/repositories/"))).toEqual(
    snapshot.repos.map((r) => reportPath(r.repo)).sort(),
  );
  for (const route of errors.slice(1))
    expect(
      readFileSync("out" + route.replace(/\/$/, "/index.html"), "utf8") ===
        readFileSync("out/404/index.html", "utf8"),
    ).toBe(true);
});

test("legacy Anchor aliases point to exported report and image", () => {
  for (const suffix of ["", "og.png"]) {
    const source = "/repositories/otter-sec/anchor/" + suffix;
    const destination = "/repositories/solana-foundation/anchor/" + suffix;
    expect(redirects).toContainEqual({ source, destination, permanent: true });
    expect(output).toContain(
      destination.slice(1) + (suffix ? "" : "index.html"),
    );
  }
});

test("both indexes link to matching evidence for every report", () => {
  for (const [index, prefix] of [
    ["data", ""],
    ["constellation", "constellation/"],
  ]) {
    const { repos } = JSON.parse(
      readFileSync("out/" + index + ".json", "utf8"),
    );
    expect(repos.map((r: { repo: string }) => r.repo).sort()).toEqual(
      snapshot.repos.map((r) => r.repo).sort(),
    );
    for (const { repo, head_sha, score } of repos) {
      const file = "out/" + prefix + "evidence/" + head_sha + ".json";
      expect(JSON.parse(readFileSync(file, "utf8")), file).toMatchObject({
        repo,
        head_sha,
        score,
      });
    }
  }
});

if (process.env.SOLPQ_ALL_PAGES === "1") {
  test.use({ reducedMotion: "reduce" });
  for (const route of [...routes, "/missing-page-check/"]) {
    test("browser coverage " + route, async ({ page, baseURL }) => {
      const failures: string[] = [];
      page.on("pageerror", (err) => failures.push(err.name));
      page.on("response", (response) => {
        if (
          response.status() >= 400 &&
          response.request().resourceType() !== "document"
        )
          failures.push(new URL(response.url()).pathname);
      });
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === baseURL
          ? route.continue()
          : route.abort(),
      );
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const response = await page.goto(route);
        expect
          .soft(response?.status())
          .toBe(route === "/missing-page-check/" ? 404 : 200);
        await page.evaluate(() => document.fonts.ready.then(() => true));
        const stats = await page.evaluate(() => {
          const ids = Array.from(
            document.querySelectorAll("[id]"),
            (el) => el.id,
          );
          const nav = performance.getEntriesByType(
            "navigation",
          )[0] as PerformanceNavigationTiming;
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            h1: document.querySelectorAll("h1").length,
            duplicates: ids.length - new Set(ids).size,
            bytes:
              nav.decodedBodySize +
              performance
                .getEntriesByType("resource")
                .reduce(
                  (n, e) =>
                    n + (e as PerformanceResourceTiming).decodedBodySize,
                  0,
                ),
            load: Math.round(nav.loadEventEnd),
          };
        });
        await page.addScriptTag({
          path: require.resolve("axe-core/axe.min.js"),
        });
        const issues = await page.evaluate(async () => {
          const engine = (window as Window & { axe?: typeof axe }).axe!;
          const result = await engine.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
            resultTypes: ["violations"],
          });
          return result.violations.map((v) => ({
            rule: v.id,
            count: v.nodes.length,
            target: v.nodes[0].target,
          }));
        });
        // A focused skip link temporarily covers the logo. Audit the resting page first.
        await page.keyboard.press("Tab");
        const skip = await page.evaluate(() =>
          document.activeElement?.matches('a[href="#content"]:focus-visible'),
        );
        if (skip) await page.keyboard.press("Enter");
        const reached = await page.evaluate(
          () => document.activeElement?.id === "content",
        );
        console.log(
          JSON.stringify({
            route,
            width,
            ...stats,
            skip,
            reached,
            issues,
            failures,
          }),
        );
        expect.soft({ ...stats, skip, reached }).toMatchObject({
          overflow: 0,
          h1: 1,
          duplicates: 0,
          skip: true,
          reached: true,
        });
        expect.soft(issues).toEqual([]);
        expect.soft(failures).toEqual([]);
        failures.length = 0;
      }
    });
  }
}
