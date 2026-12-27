import { upgrades } from "../../lib/upgrades";
export const dynamic = "force-static";
export function GET() {
  return Response.json(upgrades);
}
