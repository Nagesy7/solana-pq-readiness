import report from "../../data/token-controls.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(report);
}
