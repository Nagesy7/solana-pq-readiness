import snap from "../data/snap-reader.json";

export const snapReader = {
  ...snap,
  href: `https://github.com/${snap.repo}/blob/${snap.commit}/${snap.paths.message}`,
};

export function snapComparison(
  repo: string,
  commit: string,
  sdk: string,
  current: string,
  candidate: string,
) {
  if (repo !== snap.repo || commit !== snap.commit || sdk !== snap.sdk)
    return null;
  const before = snap.variants.find((v) => v.id === "locked");
  const after = snap.variants.find((v) => v.id === "experimental");
  if (before?.version !== current || after?.version !== candidate) return null;
  const v2 = after.outcomes.filter((o) => o.format === "v2");
  if (!v2.length) throw Error("Missing V2 wallet fixtures");
  return {
    href: snapReader.href,
    blocked: after.outcomes.some((o) => o.result !== "passed_prefix"),
    method: snap.method,
    versionRejections: v2.filter((o) => o.stage === "wallet_version_gate")
      .length,
    total: v2.length,
  };
}
