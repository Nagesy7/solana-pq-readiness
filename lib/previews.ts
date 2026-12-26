import scoreboard from "../data/scoreboard.json";
import { compareVersions, type PreviewVersions } from "./path";

/**
 * Latest preview per package that reads every published V2 fixture.
 *
 * Interactive rows receive this compact map instead of the full readiness
 * snapshot, which remains server-only here.
 */
export const previews: PreviewVersions = (() => {
  const passingByPkg = new Map<string, string[]>();
  for (const { runtime_evidence: test } of scoreboard.repos) {
    if (!test || test.fixtures <= 0) continue;
    for (const build of test.experimental ?? []) {
      if (build.passed !== test.fixtures) continue;
      const versions = passingByPkg.get(test.package) ?? [];
      versions.push(build.version);
      passingByPkg.set(test.package, versions);
    }
  }
  const result: Record<string, string> = {};
  for (const [pkg, versions] of passingByPkg) {
    const latest = [...versions].sort(compareVersions).at(-1);
    if (latest) result[pkg] = latest;
  }
  return result;
})();
