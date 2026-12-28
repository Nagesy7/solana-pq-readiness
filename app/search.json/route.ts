import { audit } from "../../lib/reports";
import { reportBrief } from "../../lib/reportBrief";
import { decisionTopics, readiness, resultLabels } from "../../lib/readiness";
import experimental from "../../data/experimental-branches.json";
import { registry } from "../../lib/infrastructure";
import gates from "../../data/gates.json";
import validators from "../../data/validator-releases.json";

export const dynamic = "force-static";

/**
 * Search opens from every page. Keep its remote index independent of the full
 * Sync graph, declarations, releases and protocol payloads.
 */
export function GET() {
  return Response.json({
    schemaVersion: 1,
    briefs: Object.fromEntries(
      audit.repos.map((repo) => [repo.repo, reportBrief(repo).detail]),
    ),
    decisions: [
      ...Object.entries(decisionTopics()).map(([section, topic]) => ({
        ...topic,
        href: "/#" + section,
      })),
      ...readiness.software.sdk.map((row) => ({
        title: row.name + "@" + row.version,
        detail:
          row.channel +
          " · " +
          row.operation +
          " · " +
          resultLabels[row.kind] +
          " · " +
          (row.testedAt?.slice(0, 10) ?? "Date unknown"),
        href: row.href,
      })),
    ],
    branches: experimental.map(({ repo, name, branch }) => [
      repo,
      name,
      branch,
    ]),
    nodes: registry.nodes.map(({ repo, pq, layer }) => [repo, pq, layer]),
    validators: validators.repositories.map(({ repo, client_ids }) => [
      repo,
      client_ids.map(({ name }) => name),
    ]),
    gates: Object.entries(gates.metadata).map(([id, { title, status }]) => [
      id,
      title ?? null,
      status ?? null,
    ]),
  });
}
