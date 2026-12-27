import report from "../../data/validator-demand.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(report);
}
