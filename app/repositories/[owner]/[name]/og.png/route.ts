import { reportBrief } from "../../../../../lib/reportBrief";
import { shareCard } from "../../../../../lib/share";
import { audit, findReport, reportParams } from "../../../../../lib/reports";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return reportParams();
}
export async function GET(
  _: Request,
  context: RouteContext<"/repositories/[owner]/[name]/og.png">,
) {
  const repo = findReport(await context.params);
  const { row, status, channel, testedSha, parser } = reportBrief(repo);
  const test = testedSha?.slice(0, 8) ?? row?.version;
  const result =
    row?.kind === "indirect"
      ? "Library only"
      : repo.source_only
        ? "Source only"
        : row?.kind === "untested"
          ? "Untested"
          : status;
  return shareCard(
    repo.name,
    repo.repo +
      " · " +
      (repo.source_note ? "Last verified source · scan" : "Scan") +
      " " +
      audit.audit_date,
    [
      [
        repo.score + "/" + (repo.max_score ?? 100),
        (parser ? "PQ scan · " : "PQ · ") + repo.short_sha,
      ],
      [
        result,
        row?.testedAt
          ? "Test · " + row.testedAt.slice(0, 10)
          : row
            ? "No dated test"
            : "Static checks",
      ],
      [
        test && test.length <= 14 ? test : repo.short_sha,
        test && test.length <= 14
          ? parser
            ? "Tested source · " + row?.version
            : channel === "source"
              ? "Tested source"
              : "Tested " + channel
          : "Scanned revision",
      ],
    ],
  );
}
