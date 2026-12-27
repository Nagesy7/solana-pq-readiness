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
// undefined means this reader has no source-pin rule. null means a required
// pin is missing or disagrees with the historical observation.
export function matchReaderSource(row: Row, pins = projects) {
  const test = row.runtime_evidence;
  if (!test?.source_built) return;
  if (
    row.repo !== "solana-foundation/explorer" &&
    row.repo !== "apfitzge/agave"
  )
    return;
  const pin = pins[row.repo];
  if (!pin || test.package !== pin.package || test.version !== pin.version)
    return null;
  if ("commit" in pin) {
    if (
      /^[a-f0-9]{40}$/.test(pin.commit) &&
      pin.commit.startsWith(test.version)
    )
      return { tested_repo: row.repo, tested_sha: pin.commit };
  } else {
    const match = pin.lock?.[0]?.match(
      /source = "git\+https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\?rev=([a-f0-9]{40})#\2"/,
    );
    if (match && match[2].startsWith(test.version))
      return { tested_repo: match[1], tested_sha: match[2] };
  }
  return null;
}

// Keep the existing published feed strict. Only the decision projection can
// present a historical result whose source pin is no longer available.
export function readerSource(row: Row, pins = projects) {
  const match = matchReaderSource(row, pins);
  if (match === null)
    throw new Error("Missing matching reader commit for " + row.repo);
  return match;
}

export function withReaderSource<T extends Row>(row: T, pins = projects) {
  const source = readerSource(row, pins);
  return source
    ? { ...row, runtime_evidence: { ...row.runtime_evidence, ...source } }
    : row;
}
