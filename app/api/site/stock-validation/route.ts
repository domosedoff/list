import { handleSiteStockValidation } from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return handleSiteStockValidation(request);
}
