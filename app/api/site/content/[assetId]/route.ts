import { handleSiteContentMedia } from "../../../../../lib/site-content";

export async function GET(_request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  return handleSiteContentMedia((await params).assetId);
}
