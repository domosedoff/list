import { handleSiteIntake } from "../../../../../lib/site-intake-adapter";
export const dynamic = "force-dynamic";
export async function POST(request: Request): Promise<Response> {
  return handleSiteIntake(request, true);
}
