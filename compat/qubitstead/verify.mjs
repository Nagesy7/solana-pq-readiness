// Re-exports the pinned QubitStead verifier for: node compat/pq/run.mjs --verifier compat/qubitstead/verify.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = "Nagesy7/qubitstead-policy-vault";
const project = JSON.parse(readFileSync(join(here, "../projects.json")))[repo];
const source = join(here, ".src", "qubitstead-policy-vault");

function git(...args) {
  return execFileSync("git", ["-C", source, ...args], { encoding: "utf8" }).trim();
}

if (!existsSync(join(source, ".git"))) {
  mkdirSync(source, { recursive: true });
  git("init", "-q");
  git("remote", "add", "origin", `https://github.com/${repo}`);
}
try {
  git("cat-file", "-e", project.commit);
} catch {
  git("fetch", "-q", "--depth", "1", "origin", project.commit);
}
git("checkout", "-q", project.commit, "--", "sdk");
for (const [path, expected] of Object.entries(project.objects)) {
  const actual = git("rev-parse", `${project.commit}:${path}`);
  if (actual !== expected) throw new Error(`${path} differs from projects.json (${actual})`);
}

const mod = await import(pathToFileURL(join(source, "sdk", "solpq-mldsa44-verifier.mjs")).href);
export const verifyVector = mod.verifyVector ?? mod.default;
export default verifyVector;
