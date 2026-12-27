import report from "../../data/token-holdout.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(report);
}
