// Export-time projection. The readiness model owns freshness and eligibility.
import { readiness, resultLabels } from "./readiness";
import { checks, type Repository } from "./audit";
import { audit } from "./reports";
import { parserPin } from "./parserPins";
import { canonicalFamilyOf } from "./upstream";

const readers = new Map(readiness.readers.rows.map((row) => [row.repo, row]));
export function reportBrief(repo: Repository) {
  const row = readers.get(repo.repo);
  const outcome =
    row?.kind === "indirect"
      ? "Library only"
      : row
        ? resultLabels[row.kind]
        : repo.source_only
          ? "Track 2 · source only"
          : "No reader";
  const status = repo.source_note ? "Last verified · " + outcome : outcome;
  const issue =
    checks.find(({ key }) => repo.checks[key].status === "FAIL") ??
    checks.find(({ key }) => repo.checks[key].status === "PARTIAL");
  const owner =
    row?.kind === "indirect" && row.packageName
      ? canonicalFamilyOf(row.packageName).upstreamRepo
      : undefined;
  const action = repo.source_note
    ? "Confirm the current repository before retesting."
    : row?.kind === "indirect"
      ? "Check the locked dependency and test the application."
      : row?.kind === "direct_fail"
        ? "Inspect the failed V2 fixtures."
        : row?.kind === "stale"
          ? "Retest the current build."
          : row?.kind === "untested"
            ? "Identify a reader to test."
            : issue
              ? "Review " + issue.label + "."
              : "Monitor the next revision.";
  // Presentation only. Keep the published readiness model and scores intact.
  const parser = parserPin(repo);
  const channel = parser ? "source" : row?.channel;
  const testedSha = parser?.tested_sha ?? row?.testedSha;
  const testedRepo = parser?.tested_repo ?? row?.testedRepo;
  const build = testedSha
    ? testedRepo + "@" + testedSha.slice(0, 8)
    : row?.packageName && row.version
      ? row.packageName + "@" + row.version
      : "";
  const provenance = row
    ? [
        row.operation,
        channel === "source" ? "source build" : channel,
        parser && row.packageName + " " + row.version,
        build,
        row.testedAt?.slice(0, 10) ?? "Test date unknown",
      ]
        .filter(Boolean)
        .join(" · ")
    : "Static checks · " + repo.head_sha.slice(0, 8) + " · " + audit.audit_date;
  const fixtures =
    row && row.fixtures !== null && row.passed !== null
      ? row.passed + "/" + row.fixtures + " V2 fixtures"
      : "";
  const detail = [status, provenance, fixtures, action]
    .filter(Boolean)
    .join(" · ");
  return {
    status,
    action,
    provenance,
    detail,
    row,
    owner,
    parser,
    channel,
    testedSha,
  };
}
