import distribution from "../../data/token-slot-distribution.json";
export const dynamic = "force-static";
export function GET() {
  return Response.json(distribution);
}
