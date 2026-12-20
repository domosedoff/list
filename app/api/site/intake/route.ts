import { getSitePublicationConfig, assertSameOrigin, readRequestBody, requestJson } from "../../../../lib/site-public-api";
import { verifyDelivery } from "../../../../lib/site-delivery";
import { isPickupPilotCart } from "../../../../lib/pickup-pilot";

export const dynamic = "force-dynamic";
function checkoutVersion() {
  const version = process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? "";
  return process.env.LIST_SITE_CHECKOUT_ENABLED === "true" && /^[\w.-]{1,80}$/u.test(version) ? version : null;
}

export async function POST(request: Request) {
  try {
    const version = checkoutVersion();
    if (!version) return requestJson({ error: "intake_disabled" }, 503);
    const config = getSitePublicationConfig();
    if (!assertSameOrigin(request, config.origin)) return requestJson({ error: "request_rejected" }, 403);
    if (request.headers.get("content-type")?.split(";",1)[0].trim() !== "application/json") return requestJson({ error: "request_rejected" }, 415);
    const key = request.headers.get("idempotency-key") ?? "";
    if (!/^[\w-]{16,128}$/u.test(key)) return requestJson({ error: "request_rejected" }, 400);
    const body = await readRequestBody(request, 32 * 1024) as Record<string, unknown> | null;
    if (!body || body.consentAccepted !== true || body.consentVersion !== version || body.website ||
        typeof body.name !== "string" || !body.name.trim() || body.name.length > 120 ||
        typeof body.phone !== "string" || !/^\+?[\d\s()-]{10,24}$/u.test(body.phone) ||
        !Array.isArray(body.lines) || !body.lines.length || body.lines.length > 100)
      return requestJson({ error: "request_rejected" }, 400);
    const lineKeys = new Set<string>();
    const allowed = body.lines.every(line => {
      if (!line || typeof line.sku !== "string" || typeof line.unit !== "string" ||
          !/^\d{1,15}(?:\.\d{1,9})?$/u.test(line.quantity) || Number(line.quantity) <= 0 ||
          lineKeys.has(line.sku)) return false;
      lineKeys.add(line.sku);
      return true;
    });
    if (!allowed) return requestJson({ error: "request_rejected" }, 400);
    if (process.env.LIST_SITE_PICKUP_PILOT_ENABLED === "true"
      && (body.fulfillment !== "pickup" || !isPickupPilotCart(body.lines)))
      return requestJson({ error: "pickup_pilot_only" }, 422);
    const headers = { origin: config.origin, "idempotency-key": key, "content-type": "application/json" };
    const intake = new URL("/api/public/site/" + config.publicId + "/intake",config.baseUrl);
    const common = { headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) } as const;
    async function receipt(upstream: Response) {
      if (!upstream.ok) return null;
      const result = await upstream.json();
      return result?.order_intake_created === true && typeof result.receipt_id === "string" &&
        /^[\w-]{24}$/u.test(result.receipt_id) ? result.receipt_id as string : null;
    }
    let fulfillment: string;
    if (body.fulfillment === "pickup") fulfillment = "Самовывоз: рынок 41-й км МКАД.";
    else if (body.fulfillment === "delivery" && typeof body.quote === "string") {
      const quote = verifyDelivery(body.quote, process.env.LIST_DELIVERY_SIGNING_KEY ?? "", Date.now(), true);
      if (!quote) return requestJson({ error: "quote_required" }, 422);
      if (quote.expiresAt <= Date.now()) {
        const saved = await receipt(await fetch(new URL(intake.pathname + "/receipt", intake), common));
        return saved ? requestJson({ receipt: saved }, 200) : requestJson({ error: "quote_expired" }, 422);
      }
      fulfillment = `Доставка: ${quote.address}. Предварительно: ${quote.meters / 1000} км, ${quote.rubles} ₽.`;
    } else if (body.fulfillment === "manual_delivery" && typeof body.address === "string" && body.address.trim().length >= 8 && body.address.length <= 240) {
      fulfillment = `Доставка: ${body.address.trim()}. Стоимость не рассчитана: подтвердить с покупателем.`;
    } else return requestJson({ error: "quote_required" }, 422);
    const payload = {
      purpose: "product_request", display_name: body.name.trim(), phone: body.phone.trim(), message:
        fulfillment + (typeof body.comment === "string" && body.comment.trim() ? "\nКомментарий: " + body.comment.trim().slice(0,600) : ""),
      consent: { accepted: true, policy_version: version },
      lines: body.lines.map(line=>({sku:line.sku,quantity:line.quantity,unit:line.unit,requested_options:line.requested_options})),
    };
    const upstream = await fetch(intake,{ ...common, method:"POST", body:JSON.stringify(payload) });
    const saved = await receipt(upstream);
    if (saved) return requestJson({ receipt:saved },200);
    if (upstream.status === 400 || upstream.status === 409) return requestJson({ error:"cart_changed" },422);
    if (upstream.status === 429) return requestJson({ error:"try_later" },429);
    return requestJson({ error:"intake_unavailable" },503);
  } catch { return requestJson({ error:"intake_unavailable" },503); }
}
