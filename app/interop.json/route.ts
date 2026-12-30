import downstreamPayment from "../../data/downstream-payment.json";
import experimentalBranches from "../../data/experimental-branches.json";
import nonceReader from "../../public/nonce-reader.json";
import feeRounding from "../../data/fee-rounding.json";
import { squadsReader } from "../../lib/readerEvidence";
import statusHistoryEvidence from "../../data/edgenet-status-history.json";
import rpcEvidence from "../../data/edgenet-version-ceiling.json";
import readerComparison from "../../data/allbridge-comparison.json";
import { reviewedRetests, readerProbe } from "../../lib/reviewed";
import {
  projectLocks,
  retestQueue,
  retestCoverage,
} from "../../lib/retest-queue";
import { retestPlan } from "../../lib/retest";
import { downstream } from "../../lib/downstream";
import { matrix, replay } from "../../lib/interop-report";
import lifiReader from "../../data/lifi-reader.json";
import { deployment } from "../../data/validator-deployments.json";
import { snapReader } from "../../lib/snapReader";
import { source } from "../../lib/site";
import { directReaders } from "../../lib/interop-direct-readers";
export const dynamic = "force-static";
export function GET() {
  return Response.json({
    schemaVersion: 1,
    experimentalBranches,
    scenario: replay,
    receipt: "/payment.json",
    matrix,
    reviewedRetests,
    readerProbe,
    squadsReader,
    rpcEvidence,
    statusHistoryEvidence,
    readerComparison: {
      ...readerComparison,
      href: "/interop/#allbridge-comparison",
    },
    retestQueue,
    retestCoverage,
    downstream,
    downstreamPayment,
    directReaders,
    dependencies: projectLocks.map(({ releases, ...row }) => ({
      ...row,
      retest: retestPlan({ ...row, releases }),
    })),
    snapReader,
    feeRounding,
    lifiReader,
    nonceReader,
    deployment,
    retests: source + "/actions/workflows/interop-retest.yml",
  });
}
