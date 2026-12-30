import jsManifest from "../compat/js/package.json";
import projects from "../compat/projects.json";
import snapshotJson from "../data/scoreboard.json";
import protocolJson from "../data/protocol-map.json";
import clientsJson from "../data/clients.json";
import deploymentsJson from "../data/validator-deployments.json";
import channelsJson from "../data/sdk-channels.json";
import rpcJson from "../data/edgenet-version-ceiling.json";
import statusJson from "../data/edgenet-status-history.json";
import paymentJson from "../data/payment.json";
import compatJson from "../compat/results.json";
import wiresJson from "../compat/wires.json";
import { runtimeState, type Repository } from "./audit";
import {
  matrix as defaultMatrix,
  tracksRelease,
  replay as defaultReplay,
} from "./interop-report";
import { matchReaderSource } from "./readerSource";
import { retestQueue as defaultRetestQueue } from "./retest-queue";
import { checked, gates, protections, upgrades } from "./roadmap";
import { reportPath } from "./site";

export const READINESS_SCHEMA = 1;

export type ResultKind =
  | "direct_pass"
  | "direct_fail"
  | "indirect"
  | "untested"
  | "inapplicable"
  | "stale";

export const resultLabels: Record<ResultKind, string> = {
  direct_pass: "Direct pass",
  direct_fail: "Direct fail",
  indirect: "Indirect dependency evidence",
  untested: "No direct test",
  inapplicable: "Does not apply",
  stale: "Stale",
};

export interface Rate {
  numerator: number;
  denominator: number;
  display: string;
}

export function rate(numerator: number, denominator: number): Rate {
  if (denominator === 0) return { numerator, denominator, display: "No data" };
  return {
    numerator,
    denominator,
    display: numerator + " of " + denominator,
  };
}

export function readerSummary(success: Rate) {
  return success.denominator
    ? success.display + " directly tested readers passed V2"
    : "Direct reader tests · " + success.display;
}

export type Channel = "stable" | "preview" | "source";

export interface ReaderRow {
  repo: string;
  name: string;
  href: string;
  kind: ResultKind;
  scannedSha: string;
  testedAt: string | null;
  operation: string;
  reason: string | null;
  fixtures: number | null;
  passed: number | null;
  testedRepo: string | null;
  testedSha: string | null;
  packageName: string | null;
  version: string | null;
  channel: Channel | null;
  kib8: ResultKind;
  kib12: ResultKind;
  signing: ResultKind;
  score: number;
}

export interface BuildRow {
  role: "sdk" | "wallet" | "rpc" | "reader" | "app";
  name: string;
  version: string;
  channel: Channel | "endpoint";
  operation: string;
  kind: ResultKind;
  passed: number | null;
  total: number | null;
  testedAt: string | null;
  cluster: string | null;
  href: string;
  note: string;
}

export interface CapabilityRow {
  id: string;
  name: string;
  target: string;
  spec: string;
  specHref: string | null;
  implementations: { client: string; status: string; href: string | null }[];
  activation: {
    cluster: string;
    value: string;
    observedAt: string | null;
    href: string | null;
  }[];
  observedUse: string;
}

export interface JourneyStep {
  name: string;
  kind: ResultKind;
  detail: string;
}

export interface JourneyRow {
  id: string;
  name: string;
  cluster: string;
  genesis: string | null;
  mode: string;
  testedAt: string | null;
  verified: boolean;
  firstBlocker: string;
  steps: JourneyStep[];
  href: string;
}

export interface ReadinessSources {
  snapshot: typeof snapshotJson;
  projects: typeof projects;
  protocol: typeof protocolJson;
  clients: typeof clientsJson;
  deployment: (typeof deploymentsJson)["deployment"];
  matrix: typeof defaultMatrix;
  replay: typeof defaultReplay;
  retestQueue: typeof defaultRetestQueue;
  channels: {
    observedAt: string;
    packages: Partial<
      Record<
        string,
        { latest?: string; experimental?: string; canary?: string }
      >
    >;
  } | null;
  legacyWeb3: string | null;
  rpc: typeof rpcJson;
  statusHistory: typeof statusJson;
  payment: typeof paymentJson;
  compat: typeof compatJson;
  wires: typeof wiresJson;
}

const defaultSources: ReadinessSources = {
  snapshot: snapshotJson,
  projects,
  protocol: protocolJson,
  clients: clientsJson,
  deployment: deploymentsJson.deployment,
  matrix: defaultMatrix,
  replay: defaultReplay,
  retestQueue: defaultRetestQueue,
  channels: channelsJson,
  legacyWeb3: jsManifest.dependencies["web3js-v1"],
  rpc: rpcJson,
  statusHistory: statusJson,
  payment: paymentJson,
  compat: compatJson,
  wires: wiresJson,
};

function asRepo(row: (typeof snapshotJson.repos)[number]): Repository {
  return row as unknown as Repository;
}

function channelOf(version: string, sourceBuilt = false): Channel {
  if (sourceBuilt || /^[a-f0-9]{7,40}$/.test(version)) return "source";
  return /^\d+\.\d+\.\d+$/.test(version) ? "stable" : "preview";
}

const maxAgeDays = 30;
const maxAgeMs = maxAgeDays * 86400000;

// Treat an undated observation as unknown. Do not refresh dates at build time.
function freshness(
  date: string | null | undefined,
  asOf: number,
): "untested" | "stale" | null {
  const stamp = Date.parse(date ?? "");
  if (!Number.isFinite(stamp) || !Number.isFinite(asOf) || stamp > asOf)
    return "untested";
  return asOf - stamp > maxAgeMs ? "stale" : null;
}

// A selective retest updates only its own rows. A group is no newer than its
// oldest fixture. An invalid explicit date cannot inherit the suite date.
function buildDate(
  rows: readonly { version: string; tested_at?: string }[],
  fallback: string,
  asOf: number,
) {
  const dates = rows.map((row) =>
    row.tested_at === undefined ? fallback : row.tested_at,
  );
  if (dates.some((date) => freshness(date, asOf) === "untested")) return null;
  return dates.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
}

function staleChannel(
  name: string,
  version: string,
  channel: Channel,
  src: ReadinessSources,
  asOf: number,
  readerRepo?: string,
) {
  if (!tracksRelease(name) || channel === "source") return false;
  const pack = src.channels?.packages?.[name];
  if (!pack || freshness(src.channels?.observedAt, asOf)) return true;
  if (channel === "stable") {
    if (!pack.latest) return true;
    // A downstream app may lock a different 1.x build than the SDK suite.
    if (readerRepo && name === "@solana/web3.js" && version.startsWith("1.")) {
      const pin = src.projects[readerRepo as keyof typeof src.projects];
      return !pin || pin.package !== name || pin.version !== version;
    }
    if (pack.latest === version) return false;
    // The pinned 1.x compatibility line is independent of npm latest.
    return !(
      name === "@solana/web3.js" &&
      version.startsWith("1.") &&
      !pack.latest.startsWith("1.") &&
      src.legacyWeb3 === "npm:" + name + "@" + version
    );
  }
  return !version || (version !== pack.experimental && version !== pack.canary);
}

function probeKind(
  passed: number | undefined,
  tested: number | undefined,
  fallback: ResultKind,
): ResultKind {
  if (!tested) return fallback;
  return passed === tested ? "direct_pass" : "direct_fail";
}

function readerKind(repo: Repository): ResultKind {
  if (repo.source_only || repo.no_reader) return "inapplicable";
  const state = runtimeState(repo);
  if (state === "LIBRARY") return "indirect";
  const evidence = repo.runtime_evidence;
  if (
    !evidence?.fixtures ||
    !evidence.version ||
    !evidence.package ||
    evidence.outcomes?.length !== evidence.fixtures
  )
    return "untested";
  if (state === "PASSED") return "direct_pass";
  if (state === "FAILED" || state === "PARTIAL") return "direct_fail";
  return "untested";
}

function v2Ids(wires: ReadinessSources["wires"]) {
  return new Set(
    wires
      .filter((wire) => wire.format === "v2")
      .map((wire) => wire.transaction),
  );
}

function uniquePairs(rows: { repo: string; commit: string }[]): {
  memberships: number;
  revisions: number;
} {
  return {
    memberships: rows.length,
    revisions: new Set(rows.map((row) => row.repo + "@" + row.commit)).size,
  };
}

export function deriveReadiness(overrides: Partial<ReadinessSources> = {}) {
  const src: ReadinessSources = { ...defaultSources, ...overrides };
  const observedAt = Date.parse(src.channels?.observedAt ?? "");
  const snapshotAt = Date.parse(src.snapshot.generated_at);
  const asOf = Math.max(
    snapshotAt,
    Number.isFinite(observedAt) ? observedAt : snapshotAt,
  );
  const repos = src.snapshot.repos.map(asRepo);
  const scored = repos.filter((repo) => !repo.source_only && !repo.no_reader);
  const expected = v2Ids(src.wires);
  const readers = scored.map((repo): ReaderRow => {
    const evidence = repo.runtime_evidence;
    const pin = matchReaderSource(repo, src.projects);
    const observed = readerKind(repo);

    const observedIds = new Set(
      evidence?.outcomes?.map((row) => row.transaction),
    );
    const testedAt =
      evidence?.tested_at ?? repo.library_test?.tested_at ?? null;
    const drift =
      evidence &&
      (pin === null ||
        expected.size !== observedIds.size ||
        [...expected].some((id) => !observedIds.has(id)) ||
        staleChannel(
          evidence.package,
          evidence.version,
          channelOf(evidence.version, evidence.source_built),
          src,
          asOf,
          repo.repo,
        ));
    const kind: ResultKind =
      observed === "untested"
        ? observed
        : (freshness(testedAt, asOf) ?? (drift ? "stale" : observed));
    const boundary = (bytes: "8192" | "12288"): ResultKind => {
      if (kind === "stale") return kind;
      if (!kind.startsWith("direct_")) return "untested";
      const probe = evidence?.size_probes?.exact_at_limit[bytes];
      if (probe && evidence?.size_probes) {
        const age = freshness(evidence.size_probes.tested_at, asOf);
        if (age) return age;
      }
      const outcomes =
        evidence?.outcomes.filter((row) => row.bytes === Number(bytes)) ?? [];
      return probeKind(
        probe?.passed,
        probe?.tested,
        probeKind(
          outcomes.filter((row) => row.result === "ok").length,
          outcomes.length,
          "untested",
        ),
      );
    };
    return {
      repo: repo.repo,
      name: repo.name,
      href: reportPath(repo.repo),
      kind,
      scannedSha: repo.head_sha,
      testedAt,
      operation: evidence?.entry ?? evidence?.decoder ?? "Read V2",
      reason:
        kind === "stale"
          ? drift
            ? "The fixture set, source pin or release channel changed or is unavailable."
            : "The observation is outside the freshness window."
          : (repo.library_test?.uses ?? repo.untested_reason ?? null),
      fixtures: evidence?.fixtures ?? repo.library_test?.fixtures ?? null,
      passed: evidence?.passed ?? repo.library_test?.passed ?? null,
      testedRepo:
        pin?.tested_repo ??
        evidence?.tested_repo ??
        (pin !== null && evidence?.source_built ? repo.repo : null),
      testedSha: pin?.tested_sha ?? evidence?.tested_sha ?? null,
      packageName: evidence?.package ?? repo.library_test?.package ?? null,
      version: evidence?.version ?? repo.library_test?.version ?? null,
      channel: evidence
        ? channelOf(evidence.version, evidence.source_built)
        : repo.library_test
          ? channelOf(repo.library_test.version)
          : null,
      kib8: boundary("8192"),
      kib12: boundary("12288"),
      signing: !kind.startsWith("direct_")
        ? kind === "stale"
          ? "stale"
          : "untested"
        : probeKind(
            evidence?.pq_runtime?.passed,
            evidence?.pq_runtime?.tested,
            "untested",
          ),
      score: repo.score,
    };
  });

  const count = (kind: ResultKind) =>
    readers.filter((row) => row.kind === kind).length;
  const passed = count("direct_pass"),
    failed = count("direct_fail");
  const tested = passed + failed,
    indirect = count("indirect"),
    untested = count("untested");
  const direct = new Set(
    readers
      .filter((row) => row.kind.startsWith("direct_"))
      .map((row) => row.repo),
  );
  const transactions = repos.filter((row) => !row.source_only);
  const withoutTest = transactions
    .filter((row) => !direct.has(row.repo))
    .map((row) => row.repo);
  const blocked = readers
    .filter((row) => row.kind === "direct_fail" || row.kind === "indirect")
    .map((row) => row.repo);
  const cohort = (members: string[], total: number) => ({
    ...rate(members.length, total),
    members,
  });
  const fixtures = Map.groupBy(
    src.compat.tests,
    (row) => row.sdk + "@" + row.version,
  );
  const sdkRows: BuildRow[] = src.matrix.map((row) => {
    // Validate every effective row date. A good minimum alone can conceal
    // an invalid or future selective retest in the same build.
    const group = fixtures.get(row.sdk + "@" + row.version) ?? [];
    const testedAt = buildDate(group, src.compat.tested_at, asOf);

    const channel = row.channel as Channel;
    const stale =
      staleChannel(row.sdk, row.version, channel, src, asOf) ||
      (row.v2.complete && row.v2.total !== expected.size);
    const kind: ResultKind =
      !row.v2.complete ||
      !row.version ||
      !row.v2.total ||
      !testedAt ||
      !tracksRelease(row.sdk)
        ? "untested"
        : (freshness(row.testedAt, asOf) ??
          freshness(testedAt, asOf) ??
          (stale
            ? "stale"
            : probeKind(row.v2.passed, row.v2.total, "untested")));
    return {
      role: "sdk",
      name: row.sdk,
      version: row.version,
      channel,
      operation: "read V2",
      kind,
      passed: row.v2.passed,
      total: row.v2.total,
      testedAt:
        testedAt && row.testedAt
          ? Date.parse(testedAt) < Date.parse(row.testedAt)
            ? testedAt
            : row.testedAt
          : null,
      cluster: null,
      href: "/interop/#release-matrix",
      note:
        kind === "stale"
          ? "This result is historical. Check the date, release channel and fixtures."
          : row.channel === "preview"
            ? "Preview build. A pass does not apply to the stable package."
            : "Stable package. A source or preview pass does not apply here.",
    };
  });

  const channelRate = (channel: Channel) => {
    const current = sdkRows.filter(
      (row) => row.channel === channel && row.kind.startsWith("direct_"),
    );
    return rate(
      current.filter((row) => row.kind === "direct_pass").length,
      current.length,
    );
  };
  const stable = channelRate("stable"),
    preview = channelRate("preview");

  const parsers = Map.groupBy(
    src.compat.tests.filter(
      (row) =>
        row.sdk === "agave-transaction-view" && expected.has(row.transaction),
    ),
    (row) => row.version,
  );
  for (const [version, tests] of parsers) {
    const passed = tests.filter((row) => row.result === "ok").length;
    const complete =
      tests.length === expected.size &&
      new Set(tests.map((row) => row.transaction)).size === expected.size;
    const testedAt = buildDate(tests, src.compat.tested_at, asOf);
    sdkRows.push({
      role: "sdk",
      name: tests[0].sdk,
      version,
      channel: channelOf(version),
      operation: "read V2",
      kind: complete
        ? (freshness(testedAt, asOf) ??
          probeKind(passed, tests.length, "untested"))
        : "untested",
      passed,
      total: tests.length,
      testedAt,
      cluster: null,
      href: "/transactions/#sdk-tests",
      note: "Published parser. The Agave fork uses a separate source pin.",
    });
  }
  const walletGroups = Map.groupBy(
    src.compat.wallets.filter(
      (row) => row.subject.startsWith("v2 ") || row.check === "off-curve owner",
    ),
    (row) => [row.sdk, row.version, row.check].join("@"),
  );
  const walletRows: BuildRow[] = [...walletGroups.values()].map((group) => {
    const { sdk, version, check } = group[0];
    const passed = group.filter((row) =>
      ["read", "unchanged", "derives"].includes(row.result),
    ).length;
    const token = check === "off-curve owner";
    const testedAt = buildDate(group, src.compat.tested_at, asOf);
    return {
      role: token ? "sdk" : "wallet",
      name: sdk,
      version,
      channel: channelOf(version),
      operation: check.startsWith("reads") ? "read V2" : check,
      kind:
        freshness(testedAt, asOf) ??
        probeKind(passed, group.length, "untested"),
      passed,
      total: group.length,
      testedAt,
      cluster: null,
      href: "/transactions/#code-matrix",
      note: token
        ? "Default token account derivation."
        : "Offline library test. Wallet signing and submission remain untested.",
    };
  });
  const appRows: BuildRow[] = src.replay.readers.map((row) => ({
    role: row.repo === "solana-foundation/explorer" ? "app" : "reader",
    name: row.name,
    version: row.revision,
    channel: channelOf(row.revision),
    operation: "Replay saved transfer",
    kind:
      src.replay.receipt.genesis !== src.payment.genesis ||
      src.replay.receipt.transactionId !== src.payment.id
        ? "stale"
        : row.checks.includes("transfer")
          ? "direct_pass"
          : "untested",
    passed: row.checks.includes("transfer") ? 1 : null,
    total: 1,
    testedAt: src.replay.testedAt,
    cluster: null,
    href: "/interop/#payment-readers",
    note: row.entry + " · " + row.checks.join(", "),
  }));
  const rpcReads = src.rpc.transactions.filter(
    (row) => row.versionCeiling.max2 === "returned",
  ).length;
  const rpcRows: BuildRow[] = [
    {
      role: "rpc",
      name: "Edgenet RPC",
      version: "maxSupportedTransactionVersion 2",
      channel: "endpoint",
      operation: "read",
      kind: src.rpc.transactions.length
        ? rpcReads === src.rpc.transactions.length
          ? "direct_pass"
          : "direct_fail"
        : "untested",
      passed: rpcReads,
      total: src.rpc.transactions.length,
      testedAt: src.rpc.checkedAt,
      cluster: "edgenet",
      href: "/interop/#squads-reader",
      note: "Read of saved finalized transactions. This is not a submission test.",
    },
    {
      role: "rpc",
      name: "Edgenet RPC",
      version: "sendTransaction",
      channel: "endpoint",
      operation: "submission",
      kind: "untested",
      passed: null,
      total: null,
      testedAt: null,
      cluster: "edgenet",
      href: "/interop/#payment-readers",
      note: "No live submission was run.",
    },
    {
      role: "rpc",
      name: "Edgenet RPC",
      version: "New transfer",
      channel: "endpoint",
      operation: "confirmation",
      kind: "untested",
      passed: null,
      total: null,
      testedAt: null,
      cluster: "edgenet",
      href: "/interop/#payment-readers",
      note: "No fresh confirmation was requested.",
    },
    ...(["default", "historical"] as const).map((lookup): BuildRow => {
      const rows = src.statusHistory.statusHistory[lookup];
      const passed = rows.filter((row) => row.status === "finalized").length;
      return {
        role: "rpc",
        name: "Edgenet RPC",
        version: "getSignatureStatuses",
        channel: "endpoint",
        operation: lookup + " lookup",
        kind:
          src.statusHistory.genesis !== src.rpc.genesis
            ? "stale"
            : probeKind(passed, rows.length, "untested"),
        passed,
        total: rows.length,
        testedAt: src.statusHistory.checkedAt,
        cluster: "edgenet",
        href: "/interop/#interop-checks",
        note: "Saved IDs found with finalized status. A missing recent status does not establish a failed transfer.",
      };
    }),
  ];
  const lookupRate = (mode: "default" | "historical") => {
    const row = rpcRows.find((result) => result.operation === mode + " lookup");
    if (!row || row.kind === "stale") return rate(0, 0);
    return rate(row.passed ?? 0, row.total ?? 0);
  };
  const capabilities: CapabilityRow[] = src.protocol.proposals.map(
    (proposal) => {
      const upgrade = upgrades.find((row) =>
        row.steps.some((step) => step.href === proposal.proposal.url),
      );
      const observations = proposal.featureGate.observations ?? [];
      return {
        id: proposal.id,
        name: proposal.title,
        target: upgrade?.target ?? "No dated target in the roadmap table",
        spec:
          proposal.proposal.state === "closed" && proposal.proposal.mergedAt
            ? "Proposal merged " + proposal.proposal.mergedAt.slice(0, 10)
            : "Proposal " + proposal.proposal.state,
        specHref: proposal.proposal.url,
        implementations: proposal.implementations.map((item) => ({
          client: item.client,
          status: item.status,
          href: item.evidence?.url ?? null,
        })),
        activation: observations.length
          ? observations.map((item) => ({
              cluster: item.cluster,
              value: item.value,
              observedAt: item.observedAt,
              href: item.evidenceUrl,
            }))
          : [
              {
                cluster: "unmapped",
                value: proposal.featureGate.activation,
                observedAt: null,
                href: null,
              },
            ],
        observedUse:
          proposal.featureGate.activation === "observed_on_cluster"
            ? "Activation observed. Usage volume is unknown."
            : "Observed use not measured.",
      };
    },
  );

  const typed = capabilities
    .find((row) => row.id === "SIMD-0759")
    ?.activation.find((item) => item.cluster === "Edgenet");
  const clusterGates = gates.map(
    ([name, mainnet, testnet, devnet, edgenet]) => ({
      name,
      mainnet,
      testnet,
      devnet,
      edgenet,
    }),
  );

  const unknownStake = src.clients.other.reduce(
    (sum, row) => sum + row.stake_pct,
    0,
  );
  const validators = {
    checkedAt: src.clients.checked_at,
    slot: src.clients.mainnet_slot,
    indexedStakePct: src.clients.indexed_stake_pct,
    unknownStakePct: Number(unknownStake.toFixed(2)),
    versionsVerified: false,
    proxyLimit:
      "Gossip client IDs and stake shares are not verified running versions.",
    clients: src.clients.clients.map((client) => ({
      name: client.name,
      repo: client.repo,
      stakePct: client.stake_pct,
      validators: client.validators,
      version: "Unknown",
    })),
    other: src.clients.other,
    edgenet: {
      cluster: src.deployment.cluster,
      genesis: src.deployment.genesis_hash,
      nodes: src.deployment.node_count,
      observedAt: src.deployment.observed_at,
      builds: src.deployment.builds.map((build) => ({
        client: build.client,
        repo: build.repo,
        commit: build.commit,
        indexedCommit: build.indexed_commit,
        relation: build.snapshot_relation,
        nodes: build.nodes,
      })),
      limits: src.deployment.limits,
    },
  };

  const queue = src.retestQueue.map((row) => ({
    ...row,
    projects: [
      ...new Map(
        row.projects.map((project) => [
          project.repo + "@" + project.commit,
          project,
        ]),
      ).values(),
    ],
  }));
  const retestProjects = queue.flatMap((row) => row.projects);
  const revisions = uniquePairs(retestProjects);

  const payment = src.replay;
  const journeys: JourneyRow[] = [
    {
      id: payment.scenario,
      name: "Saved Edgenet system transfer",
      cluster: "edgenet",
      genesis: src.payment.genesis,
      mode: payment.mode,
      testedAt: payment.testedAt,
      verified: false,
      firstBlocker:
        "Offline replay reads a saved wire. It does not sign, submit or confirm a new payment.",
      href: "/interop/#payment-readers",
      steps: [
        {
          name: "Construct",
          kind: "untested",
          detail: "Saved V2 wire from slot " + src.payment.slot + ".",
        },
        {
          name: "Sign",
          kind: "untested",
          detail:
            "The saved receipt is already signed. No wallet session was run.",
        },
        {
          name: "Submit",
          kind: "untested",
          detail: "Offline replay does not submit a transaction.",
        },
        {
          name: "Confirm",
          kind: "untested",
          detail:
            src.payment.commitment === "finalized"
              ? "The saved payment was finalized at observation. A new confirmation was not requested."
              : "Confirmation of a new payment is untested.",
        },
        {
          name: "Read back",
          kind: appRows.some((row) => row.kind === "stale")
            ? "stale"
            : appRows.length &&
                appRows.every((row) => row.kind === "direct_pass")
              ? "direct_pass"
              : "untested",
          detail:
            appRows.filter((row) => row.kind === "direct_pass").length +
            " pinned readers decoded the saved transfer offline.",
        },
      ],
    },
    {
      id: "wallet-transfer",
      name: "Wallet signs and sends a V2 transfer",
      cluster: "edgenet",
      genesis: src.rpc.genesis,
      mode: "not-run",
      testedAt: null,
      verified: false,
      firstBlocker: "Wallet signing was not tested.",
      href: "/transactions/#code-matrix",
      steps: [
        {
          name: "Connect",
          kind: "untested",
          detail: "No wallet session was recorded.",
        },
        {
          name: "Sign",
          kind: "untested",
          detail: "Signing is separate from the reader tests.",
        },
        {
          name: "Submit",
          kind: "untested",
          detail: "Submission was not run.",
        },
        {
          name: "Confirm",
          kind: "untested",
          detail: "Confirmation of a wallet send is unknown.",
        },
        {
          name: "Read back",
          kind: "untested",
          detail:
            "No wallet transfer was available to read back. See the separate parser tests.",
        },
      ],
    },
  ];

  const kib8Readers = readers.filter(
    (row) => row.kib8 === "direct_pass",
  ).length;
  const kib12Readers = readers.filter(
    (row) => row.kib12 === "direct_pass",
  ).length;
  const signingPasses = readers.filter(
    (row) => row.signing === "direct_pass",
  ).length;
  const sourceOnly = repos.filter((repo) => repo.source_only).length;
  const noReader = repos.filter(
    (repo) => repo.no_reader && !repo.source_only,
  ).length;

  const lead =
    (tested
      ? rate(passed, tested).display +
        " readers with indexed direct tests passed V2"
      : "Indexed direct reader tests · No data") +
    " · " +
    (scored.length - tested) +
    " more eligible readers lack a direct test in the index";
  const model = {
    schemaVersion: READINESS_SCHEMA,
    generatedAt: src.snapshot.generated_at,
    auditDate: src.snapshot.audit_date,
    edgenetVersion: src.snapshot.edgenet_version,
    protocolGeneratedAt: src.protocol.generatedAt,
    scoring: {
      track1: "50/20/10/20",
      average: src.snapshot.avg_score,
      scoredReaders: scored.length,
      eligiblePoints: scored.reduce((sum, repo) => sum + repo.score, 0),
      method:
        "Track 1 · source / V2 reader / 12 KiB / PQ signing or verification",
      note: "Project scores stay available for triage. They are not a network or journey grade.",
    },
    lead,
    readers: {
      eligible: scored.length,
      stale: count("stale"),
      withoutTest: cohort(withoutTest, transactions.length),
      blocked: cohort(blocked, scored.length),
      excluded: repos
        .filter((row) => row.source_only || row.no_reader)
        .map((row) => ({
          repo: row.repo,
          scannedSha: row.head_sha,
          kind: "inapplicable",
          reason: row.source_only ? "source_only" : "no_reader",
          href: reportPath(row.repo),
        })),
      passed,
      failed,
      tested,
      indirect,
      untested,
      sourceOnly,
      noReader,
      coverage: rate(tested, scored.length),
      success: rate(passed, tested),
      verified: rate(passed, scored.length),
      rows: readers,
    },
    sizes: {
      kib8: {
        readers: rate(kib8Readers, scored.length),
        activation: clusterGates.find((row) => row.name.includes("8 KB")),
      },
      kib12: {
        readers: rate(kib12Readers, scored.length),
        spec: capabilities.find((row) => row.id === "SIMD-0791") ?? null,
      },
      signing: rate(signingPasses, readers.length),
      submission: {
        kind: "untested" as ResultKind,
        detail: "No live submission was run.",
      },
      confirmation: {
        defaultLookup: lookupRate("default"),
        historicalLookup: lookupRate("historical"),
      },
    },
    software: {
      stable,
      preview,
      apps: appRows,
      sdk: sdkRows,
      wallets: walletRows,
      rpc: rpcRows,
    },
    network: {
      capabilities,
      typed: typed ?? null,
      gatesChecked: checked,
      clusterGates,
      targets: protections.map((row) => ({
        name: row.name,
        target: row.target,
        today: row.today,
      })),
      validators,
    },
    journeys,
    blockers: {
      memberships: revisions.memberships,
      revisions: revisions.revisions,
      queue: queue.map((row) => ({
        sdk: row.sdk,
        version: row.version,
        projects: row.projects.length,
        revisions: row.projects,
        href: row.href,
        command: row.command,
      })),
      next: [
        {
          audience: "SDK maintainer",
          text: "Retest the exact stable Kit or web3.js package. Do not treat a preview pass as a stable result.",
          href: "/interop/#release-matrix",
        },
        {
          audience: "Wallet integrator",
          text: "Wallet not directly tested for signing. Start with the published parser result, then run a signing session.",
          href: "/transactions/#code-matrix",
        },
        {
          audience: "Project owner",
          text:
            indirect +
            " scored readers still have dependency evidence only. Run the isolated reader test.",
          href: "/?track=runtime&runtime=LIBRARY#repositories",
        },
        {
          audience: "Correction",
          text: "Report a release or identity correction with the repository, commit, package and fixture result.",
          href: "https://github.com/vardekxyz/solana-pq-readiness/issues",
        },
      ],
    },
    adoption: {
      measured: [
        {
          name: "Edgenet typed-transaction activation",
          value: typed?.value ?? "Unknown",
          observedAt: typed?.observedAt ?? null,
          cluster: "Edgenet",
        },
        {
          name: "Saved finalized transfer",
          value:
            src.payment.commitment === "finalized"
              ? "Slot " + src.payment.slot
              : "Unknown",
          observedAt: src.payment.observedAt,
          cluster: "Edgenet",
          note: "One saved receipt gives no population estimate.",
        },
        {
          name: "Mainnet gossip client share",
          value: src.clients.indexed_stake_pct + "% indexed stake",
          observedAt: src.clients.checked_at,
          cluster: "mainnet",
          note: validators.proxyLimit,
        },
      ],
      unknown: [
        "Mainnet post-quantum transaction share",
        "Wallet user populations",
        "Exact validator running versions",
      ],
      modeled:
        "Mainnet size overflow figures are modeled from sampled wires. They are not observed PQ adoption.",
    },
    provenance: {
      refresh: "Existing daily rescan only",
      fixtures: [...expected],
      channelsObservedAt: src.channels?.observedAt ?? null,
      freshness: {
        asOf: Number.isFinite(asOf) ? new Date(asOf).toISOString() : null,
        maxAgeDays,
      },
      rpcGenesis: src.rpc.genesis,
      statusGenesis: src.statusHistory.genesis,
      replayDigest: src.replay.receipt.wireSha256,
      readerPins: readers
        .filter((row) => row.kind === "direct_pass")
        .map((row) => ({
          repo: row.repo,
          scannedSha: row.scannedSha,
          testedRepo: row.testedRepo,
          testedSha: row.testedSha,
          version: row.version,
          channel: row.channel,
        })),
    },
  };

  return model;
}

export const readiness = deriveReadiness();

export function decisionTopics(model = readiness) {
  const { typed } = model.network;
  return {
    network: {
      title: "Network activation and validator stake",
      detail:
        "Edgenet V2 · " +
        (typed?.value ?? "Unknown") +
        (typed?.observedAt ? " on " + typed.observedAt : "") +
        ". Mainnet PQ use is unknown.",
    },
    software: {
      title: "Direct reader coverage and stable SDK releases",
      detail:
        model.lead +
        ". Kit and web3.js V2 passes · " +
        model.software.stable.display +
        " stable, " +
        model.software.preview.display +
        " preview.",
    },
    journeys: {
      title: "Wallet signing and RPC confirmation",
      detail:
        "Wallet signing, submission and fresh confirmation remain untested. The saved payment replay runs offline.",
    },
    adoption: {
      title: "Observed adoption and modeled capacity",
      detail:
        "Mainnet PQ transaction share is unknown. The size model uses sampled wires.",
    },
  };
}

export function readinessCopy(model = readiness) {
  const lines = [
    "SolPQ decision summary",
    "Snapshot " + model.generatedAt + " · Edgenet " + model.edgenetVersion,
    "Readers: " +
      model.lead +
      ". Coverage " +
      model.readers.coverage.display +
      ". Verified share " +
      model.readers.verified.display +
      ".",
    "In the index, " +
      model.readers.withoutTest.display +
      " transaction projects lack a direct reader test and " +
      model.readers.blocked.display +
      " eligible readers have direct or dependency blockers.",
    "Edgenet V2 · " +
      (model.network.typed?.value ?? "Unknown") +
      " · " +
      (model.network.typed?.observedAt ?? "Undated"),
    "Kit and web3.js: " +
      model.software.stable.display +
      " stable builds passed V2 · " +
      model.software.preview.display +
      " previews passed V2.",
    "8 KiB readers: " +
      model.sizes.kib8.readers.display +
      ". 12 KiB readers: " +
      model.sizes.kib12.readers.display +
      ". Signing: " +
      model.sizes.signing.display +
      ".",
    decisionTopics(model).journeys.detail,
    "RPC lookups of saved IDs · " +
      model.sizes.confirmation.defaultLookup.display +
      " recent, " +
      model.sizes.confirmation.historicalLookup.display +
      " historical.",
    "Adoption: mainnet post-quantum use is Unknown. Gossip stake is a proxy, not a verified version.",
    "Retest reach: " +
      model.blockers.memberships +
      " queue memberships across " +
      model.blockers.revisions +
      " unique repository revisions.",
    "Project rubric · 50/20/10/20. https://solpq.xyz/#scoring",
    "Release evidence · https://solpq.xyz/#software",
  ];
  return lines.join("\n");
}

export function readinessExport(model = readiness) {
  return {
    schemaVersion: model.schemaVersion,
    generatedAt: model.generatedAt,
    auditDate: model.auditDate,
    edgenetVersion: model.edgenetVersion,
    protocolGeneratedAt: model.protocolGeneratedAt,
    scoring: model.scoring,
    lead: model.lead,
    readers: {
      ...model.readers,
      rows: model.readers.rows.map(({ score: _score, ...row }) => row),
    },
    sizes: model.sizes,
    software: model.software,
    network: model.network,
    journeys: model.journeys,
    blockers: model.blockers,
    adoption: model.adoption,
    provenance: model.provenance,
    copy: readinessCopy(model),
  };
}
