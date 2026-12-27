import report from "../../replay/laserstream/token-placement.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(report);
}
