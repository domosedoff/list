import { getPublicRetailDiscounts, requestJson } from "../../../../lib/site-public-api";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store, max-age=0" };
  try {
    return requestJson({ rules: await getPublicRetailDiscounts() }, 200, headers);
  } catch {
    return requestJson({ error: "discounts_unavailable" }, 503, headers);
  }
}
