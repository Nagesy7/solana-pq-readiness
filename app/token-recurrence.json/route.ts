import report from "../../replay/laserstream/token-recurrence.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(report);
}
