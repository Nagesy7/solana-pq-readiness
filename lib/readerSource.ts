import projects from "../compat/projects.json";

type Row = {
  repo: string;
  runtime_evidence?: {
    source_built?: boolean;
    package: string;
    version: string;
  };
};

// Run only during export. The checkout SHA identifies the scanned project,
// while the test may compile a different repository selected by Cargo.lock.
export function readerSource(row: Row) {
  const test = row.runtime_evidence;
  if (!test?.source_built) return;
  if (
    row.repo !== "solana-foundation/explorer" &&
    row.repo !== "apfitzge/agave"
  )
    return;
  const pin = projects[row.repo];
  if (test.package !== pin.package || test.version !== pin.version)
    throw new Error("Reader test and source pin disagree for " + row.repo);
  if ("commit" in pin) {
    if (
      /^[a-f0-9]{40}$/.test(pin.commit) &&
      pin.commit.startsWith(test.version)
    )
      return { tested_repo: row.repo, tested_sha: pin.commit };
  } else {
    const match = pin.lock[0].match(
      /source = "git\+https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\?rev=([a-f0-9]{40})#\2"/,
    );
    if (match && match[2].startsWith(test.version))
      return { tested_repo: match[1], tested_sha: match[2] };
  }
  throw new Error("Missing matching reader commit for " + row.repo);
}

export function withReaderSource<T extends Row>(row: T) {
  const source = readerSource(row);
  return source
    ? { ...row, runtime_evidence: { ...row.runtime_evidence, ...source } }
    : row;
}
