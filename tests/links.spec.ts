import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import snapshot from "../data/scoreboard.json";

const site = "https://solpq.xyz";
const exported = readdirSync("out", { recursive: true, withFileTypes: true });
const files = new Set(
  exported.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)),
);
const pages = [...files].filter((file) => file.endsWith(".html"));
const html = new Map(pages.map((file) => [file, readFileSync(file, "utf8")]));

test("every internal link and anchor resolves", () => {
  const broken = new Set<string>();
  for (const [file, text] of html) {
    const base = site + "/" + file.slice(4).replace(/index\.html$/, "");
    for (const [, raw] of text.matchAll(
      /<(?:a|link|img|script)\b[^>]*?\s(?:href|src)="([^"]+)"/g,
    )) {
      const url = new URL(raw.replaceAll("&amp;", "&"), base);
      if (url.origin !== site) continue;
      let target = join("out", decodeURIComponent(url.pathname));
      if (!files.has(target)) target = join(target, "index.html");
      const id = decodeURIComponent(url.hash.slice(1));
      if (
        !files.has(target) ||
        (id && !html.get(target)?.includes(`id="${id}"`))
      )
        broken.add(`${raw} on ${base}`);
    }
  }
  expect([...broken]).toEqual([]);
});

test("a repository that GitHub no longer serves has no links into it", () => {
  const gone = snapshot.repos.filter((repo) => "source_note" in repo);
  expect(gone.length).toBeGreaterThan(0);
  for (const { repo, url } of gone) {
    const page = html.get(`out/repositories/${repo.toLowerCase()}/index.html`)!;
    expect(page).toContain("GitHub returned 404");
    expect(page).toContain("The reason is unknown.");
    expect(page).not.toContain(`href="${url}`);
  }
});
