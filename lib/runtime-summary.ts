import snapshot from "../data/scoreboard.json";
import { runtimeState, type Repository } from "./audit";

const projects = (snapshot.repos as unknown as Repository[]).filter(
  (row) => !row.source_only,
);
const states = projects.map(runtimeState);
const order = [
  "PASSED",
  "PARTIAL",
  "FAILED",
  "LIBRARY",
  "UNTESTED",
  "NO_READER",
];
const cohorts = order
  .map((status) => ({
    status,
    count: states.filter((state) => state === status).length,
    href: "/?track=runtime&runtime=" + status + "#repositories",
  }))
  .filter(({ count }) => count > 0);
if (cohorts.reduce((sum, group) => sum + group.count, 0) !== projects.length)
  throw Error("Unexpected transaction reader status");

export const runtimeSummary = {
  indexedAt: snapshot.generated_at,
  transactionProjects: projects.length,
  sourceOnly: snapshot.repos.length - projects.length,
  scoredReaders: snapshot.repos.length - snapshot.grade_counts.SOURCE,
  directTests: states.filter((s) => ["PASSED", "PARTIAL", "FAILED"].includes(s))
    .length,
  cohorts,
};
