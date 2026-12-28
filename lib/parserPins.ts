// Export only. Read the probe's public source manifest as text, never execute it.
// A different version or repository must not inherit the current parser pin.
import { readFileSync } from "node:fs";
import { sourceBuilt } from "./parsers";
import type { Repository } from "./audit";

const manifest = readFileSync("compat/c/probe.py", "utf8");
const sources = new Map(
  [
    ...manifest.matchAll(
      /^\s*"([^"]+)":\s*\("([\w.-]+\/[\w.-]+)",\s*"([a-f0-9]{40})",/gm,
    ),
  ].map(([, id, tested_repo, tested_sha]) => [id, { tested_repo, tested_sha }]),
);
const parsers = new Map(
  [...manifest.matchAll(/^\s*\("([^"]+)",\s*"([^"]+)",\s*"([^"]+)"\),/gm)].map(
    ([, id, name, version]) => [
      name,
      { version, source: sources.get(id === "ledger" ? "app-solana" : id) },
    ],
  ),
);

export function parserPin(repo: Pick<Repository, "repo" | "runtime_evidence">) {
  const test = repo.runtime_evidence;
  if (!test || !sourceBuilt.includes(test.package)) return;
  const parser = parsers.get(test.package);
  if (
    !parser?.source ||
    parser.version !== test.version ||
    parser.source.tested_repo !== repo.repo
  )
    throw Error(
      "No matching C parser source for " + repo.repo + " at " + test.version,
    );
  return parser.source;
}
