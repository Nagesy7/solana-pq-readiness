import report from "../../data/token-peaks.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(report);
}
