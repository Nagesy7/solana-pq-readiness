import { runtimeSummary } from "./runtime-summary";
import { retestQueue } from "./retest-queue";
import { reviewedRetests } from "./reviewed";
import { deployment } from "../data/validator-deployments.json";

const reviewed = retestQueue.filter((r) => r.review);
const passing = new Set(
  reviewedRetests
    .filter((r) => {
      const tests = r.outcomes.filter((o) => o.format === "v2");
      return tests.length > 0 && tests.every((o) => o.result === "passed");
    })
    .map((r) => r.href),
);

export const progress = {
  ...runtimeSummary,
  href: "/sync/#pq-progress",
  lockedVersions: {
    total: retestQueue.length,
    reviewed: reviewed.length,
    allV2Passed: reviewed.filter((r) => r.review && passing.has(r.review.href))
      .length,
    projects: new Set(retestQueue.flatMap((r) => r.projects.map((p) => p.repo)))
      .size,
    href: "/interop/#retest-queue",
  },
  validators: {
    cluster: deployment.cluster,
    observedAt: deployment.observed_at,
    collectedAt: deployment.generated_at,
    builds: deployment.builds.length,
    matchingSource: deployment.builds.filter(
      (b) => b.snapshot_relation === "same commit",
    ).length,
    href: "/interop/#validators",
  },
};
