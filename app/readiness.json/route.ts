import { readinessExport } from "../../lib/readiness";

export const dynamic = "force-static";

export function GET() {
  return Response.json(readinessExport());
}
