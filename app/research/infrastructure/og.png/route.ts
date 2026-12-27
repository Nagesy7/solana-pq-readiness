import { shareCard } from "../../../../lib/share";
import data from "../../../../data/validator-demand.json";
export const dynamic = "force-static";
export function GET() {
  return shareCard(
    "SolPQ Infrastructure Lab",
    "Validator storage · Modeled ledger demand",
    [
      [data.blocks.toLocaleString("en-US"), "Observed blocks"],
      [String(data.intervals.length), "15-minute windows"],
      [String(data.scenarios.length), "PQ adoption scenarios"],
    ],
  );
}
