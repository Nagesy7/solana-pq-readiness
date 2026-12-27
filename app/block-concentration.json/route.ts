import { concentration } from "../../lib/blockConcentration";

export const dynamic = "force-static";
export function GET() {
  return Response.json(concentration);
}
