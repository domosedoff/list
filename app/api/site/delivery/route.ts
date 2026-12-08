import { getSitePublicationConfig, assertSameOrigin, readRequestBody, requestJson } from "../../../../lib/site-public-api";
import { deliveryQuotesEnabled, estimateDelivery } from "../../../../lib/site-delivery";

export const dynamic = "force-dynamic";
let minute = { id: -1, requests: 0 };
let day = { id: -1, requests: 0 };

export async function POST(request: Request) {
  try {
    if (!deliveryQuotesEnabled()) return requestJson({ error: "delivery_unavailable" }, 503);
    if (!assertSameOrigin(request, getSitePublicationConfig().origin)) return requestJson({ error: "request_rejected" }, 403);
    if (request.headers.get("content-type")?.split(";",1)[0].trim() !== "application/json") return requestJson({ error: "request_rejected" }, 415);
    const input = await readRequestBody(request, 1024) as { address?: unknown; addressShareAccepted?: unknown };
    if (input?.addressShareAccepted !== true) return requestJson({ error: "address_sharing_required" }, 400);
    const address = typeof input?.address === "string" ? input.address.trim() : "";
    if (address.length < 8 || address.length > 240) return requestJson({ error: "address_required" }, 400);
    const now = Date.now(), dayId = Math.floor(now / 86400000), minuteId = Math.floor(now / 60000);
    if (day.id !== dayId) day = { id: dayId, requests: 0 };
    if (minute.id !== minuteId) minute = { id: minuteId, requests: 0 };
    if (day.requests >= 100 || minute.requests >= 12) return requestJson({ error: "delivery_unavailable" }, 429);
    day.requests++; minute.requests++;
    const quote = await estimateDelivery(address, {
      geocoder: process.env.LIST_YANDEX_GEOCODER_KEY!, router: process.env.LIST_YANDEX_ROUTER_KEY!,
      signing: process.env.LIST_DELIVERY_SIGNING_KEY!,
    });
    return quote ? requestJson({ quote }, 200) : requestJson({ error: "address_unconfirmed" }, 422);
  } catch { return requestJson({ error: "delivery_unavailable" }, 503); }
}
