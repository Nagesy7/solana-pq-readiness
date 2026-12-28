import evidence from "../data/interop-direct-readers.json";

type Observation = {
  fixture: string;
  read: string;
  size?: string;
  roundtrip?: string;
};

export type ReaderProject = {
  project: string;
  revision: string;
  checks: {
    scope: string;
    source: { path: string; start: number; end: number }[];
    limitations: string;
    size?: string;
    forwarding?: string;
    substitutedReply?: string;
    observations?: Observation[];
  }[];
};

export const directReaders: {
  observedAt: string;
  href: string;
  fixtures: Record<string, number>;
  isolated: ReaderProject[];
  partial: ReaderProject[];
  blocked: ReaderProject[];
  additions: ReaderProject[];
  additionalChecks: ReaderProject[];
} = evidence;

const functions = directReaders.isolated.flatMap(({ checks }) => checks);
const v2 = functions
  .flatMap(({ observations }) => observations ?? [])
  .filter(({ fixture }) => fixture.startsWith("v2-"));

export const directReaderCounts = {
  original:
    evidence.isolated.length +
    evidence.partial.length +
    evidence.blocked.length,
  functions: functions.length,
  observations: v2.length,
  parseStops: v2.filter(({ read }) => read === "Parse stopped").length,
  sizeStops: v2.filter(({ read }) => read === "Size stopped before read")
    .length,
  substitutedReplies: functions.filter((check) => check.substitutedReply)
    .length,
};
