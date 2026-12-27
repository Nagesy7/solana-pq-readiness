import { sdkHistory } from "../../lib/sdkHistory";
export const dynamic = "force-static";
export function GET() {
  return Response.json({ schemaVersion: 1, observations: sdkHistory });
}
