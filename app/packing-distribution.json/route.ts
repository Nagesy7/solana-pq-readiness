import report from "../../replay/laserstream/fixtures/packing-distribution.json";
import { datasetCredit } from "../../lib/providers";

export const dynamic = "force-static";

export function GET() {
  const parentDataset = "/peak-byte-pressure.json";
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
