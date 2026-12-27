import squads from "../data/squads-reader.json";

export const squadsReader = {
  ...squads,
  sdk: "@solana/kit",
  href: "/interop/#squads-reader",
  source: `https://github.com/${squads.repo}/blob/${squads.commit}/${squads.path}`,
};

export function readerCheck(project: { repo: string; commit: string }) {
  if (project.repo !== squads.repo || project.commit !== squads.commit)
    return null;
  const max = squads.request.maxSupportedTransactionVersion;
  return {
    href: squadsReader.href,
    path: squads.path,
    sdk: squadsReader.sdk,
    maxSupportedTransactionVersion: max,
    next: `The separate smart-account-core reader uses Kit and requests transactions through V${max}. Test the RPC version limit and transaction ID before decoding. Verify account resolution separately.`,
  };
}
