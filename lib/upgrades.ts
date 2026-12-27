import { readerCheck } from "./readerEvidence";
import registry from "../data/sdk-channels.json";
import targets from "../data/interop-retest-targets.json";
import probe from "../data/allbridge-comparison.json";
import { reviewedRetests } from "./reviewed";
import { projectLocks } from "./retest-queue";
import { snapComparison } from "./snapReader";
import { resolutionHref, upgradeHref } from "./retest";

type Review = (typeof reviewedRetests)[number];
export function compareFixtures(before: Review, after: Review) {
  if (before.sdk !== after.sdk) throw Error("Different SDKs");
  const changed = after.outcomes.flatMap((next) => {
    const prev = before.outcomes.find(
      (o) => o.transaction === next.transaction && o.format === next.format,
    );
    if (!prev) throw Error("Different fixture sets");
    return prev.result === next.result
      ? []
      : [
          {
            transaction: next.transaction,
            format: next.format,
            change: next.result === "passed" ? "gain" : "loss",
          },
        ];
  });
  const loss = changed.some((c) => c.change === "loss");
  const passes = after.outcomes.every((o) => o.result === "passed");
  return {
    changed,
    verdict: loss
      ? "regression"
      : passes
        ? "passes-fixtures"
        : "incomplete-support",
  };
}

function review(sdk: string, version: string) {
  return reviewedRetests.find((r) => r.sdk === sdk && r.version === version);
}

const priority = [
  "latest",
  "pq",
  "post-quantum",
  "quantum",
  "experimental",
  "next",
  "beta",
  "canary",
  "alpha",
];
export function orderedChannels(sdk: string, tags: Record<string, string>) {
  if (!targets.targets.some((t) => t.package === sdk))
    throw Error("Unknown SDK in channel snapshot");
  if (
    !tags.latest ||
    tags.latest.includes("-") ||
    Object.entries(tags).some(
      ([tag, version]) =>
        !priority.includes(tag) ||
        !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/.test(version),
    )
  )
    throw Error("Invalid SDK release channel");
  return priority
    .filter((tag) => Object.hasOwn(tags, tag))
    .map((tag) => [tag, tags[tag]] as const);
}

function family(sdk: string, tags: Record<string, string>) {
  const ordered = orderedChannels(sdk, tags);
  const target = targets.targets.find((t) => t.package === sdk)!;
  const projects = projectLocks.filter((p) => p.package === sdk);
  const channels = ordered.map(([tag, version]) => {
    const evidence = review(sdk, version);
    const channel =
      tag === "latest"
        ? "stable"
        : ["pq", "post-quantum", "quantum"].includes(tag)
          ? "pq"
          : "experimental";
    return {
      tag,
      channel,
      version,
      controls: evidence?.controls ?? null,
      v2: evidence?.v2 ?? null,
      testedAt: evidence?.testedAt ?? null,
      href: evidence?.href ?? null,
      command:
        "python3 scripts/interop_retest.py --package " +
        sdk +
        " --version " +
        version +
        " --fail-on-regression",
    };
  });
  const plans = projects.map((project) => {
    const current =
      project.releases.length === 1 && project.status === "single"
        ? project.releases[0].version
        : null;
    const before = current ? review(sdk, current) : undefined;
    const comparisons = channels.flatMap(({ tag, version }) => {
      const after = review(sdk, version);
      if (!current || !before || !after || current === version) return [];
      const comparison = compareFixtures(before, after);
      // A pinned reader replay is stronger evidence than an SDK-only substitution.
      const isolated =
        probe.repo === project.repo &&
        probe.commit === project.commit &&
        probe.sdk === sdk &&
        probe.variants.find((v) => v.id === "locked")?.version === current &&
        probe.variants.find((v) => v.id === "preview" && v.version === version);
      const readerBlocked =
        isolated && isolated.outcomes.some((o) => o.result !== "roundtrip");
      return [
        {
          tag,
          version,
          ...comparison,
          reader: isolated
            ? {
                href: "/interop/#allbridge-comparison",
                blocked: Boolean(readerBlocked),
              }
            : snapComparison(
                project.repo,
                project.commit,
                sdk,
                current,
                version,
              ),
        },
      ];
    });
    const candidate = comparisons.find(
      (c) => c.verdict === "passes-fixtures" && !c.reader?.blocked,
    );
    const already = before?.outcomes.every((o) => o.result === "passed");
    const action = !current
      ? project.status === "multiple"
        ? "identify-import"
        : "resolve-lock"
      : !before
        ? "replay-lock"
        : already
          ? "verify-reader"
          : candidate
            ? "simulate-reader"
            : comparisons.some((c) => c.reader?.blocked)
              ? "adapt-reader"
              : "await-evidence";
    return {
      repo: project.repo,
      commit: project.commit,
      status: project.status,
      versions: project.versions,
      current,
      application: "untested",
      separateReader: readerCheck(project),
      action,
      candidate: action === "simulate-reader" ? candidate?.version : null,
      comparisons,
      upgradeHref: upgradeHref(sdk, project.repo),
      href: resolutionHref(project.repo),
    };
  });
  const adoption = { latest: 0, other: 0, multiple: 0, unknown: 0 };
  for (const plan of plans) {
    if (plan.current)
      adoption[plan.current === tags.latest ? "latest" : "other"]++;
    else adoption[plan.status === "multiple" ? "multiple" : "unknown"]++;
  }
  return { sdk, baseline: target.baseline, channels, adoption, plans };
}

if (
  targets.targets.some((t) => !Object.hasOwn(registry.packages, t.package)) ||
  !Number.isFinite(Date.parse(registry.observedAt))
)
  throw Error("Incomplete SDK snapshot");

// Registry reports follow probe order. Keep the public view stable across refreshes.
export function orderedFamilies(
  packages: Record<string, Record<string, string>>,
) {
  return Object.keys(packages)
    .sort()
    .map((sdk) => family(sdk, packages[sdk]));
}

export const upgrades = {
  schemaVersion: 1,
  observedAt: registry.observedAt,
  source: "npm dist-tags",
  scope:
    "Indexed library-blocked projects only. Lockfiles do not establish production use. Comparisons substitute reviewed SDK fixture outcomes, not application builds. Test candidates in isolation before changing dependencies.",
  families: orderedFamilies(registry.packages),
};
