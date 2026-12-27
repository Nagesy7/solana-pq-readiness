import report from "../../replay/laserstream/fixtures/token-concentration.json";
import { datasetCredit } from "../../lib/providers";

export const dynamic = "force-static";

export function GET() {
  const parentDataset = "/token-cohorts.json";
  const { service } = datasetCredit(parentDataset);
  return Response.json({
    ...report,
    parentDataset,
    cluster: "mainnet-beta",
    commitment: "finalized",
    source: service.source,
    ...service.metadata,
  });
}
