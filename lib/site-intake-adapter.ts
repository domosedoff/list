import data from "../app/catalog/catalog-products.json";
import { assertSameOrigin, getPublicSiteCatalog, getSitePublicationConfig, readRequestBody, requestJson, PublicSiteApiError } from "./site-public-api";
import { siteCheckoutVersion } from "./site-cart-capabilities";
import { buildIntakePayload, parseIntakeReceipt, validIntakeKey } from "./site-intake-protocol";
import { verifyDelivery } from "./site-delivery";
import { findPublishedVariant } from "./site-checkout";

type Dependencies = { fetcher?: typeof fetch; catalog?: typeof getPublicSiteCatalog };
const limit = 32 * 1024;
let windowStart = 0, calls = 0;
function allowed(now: number) {
  if (now < windowStart || now - windowStart >= 60_000) { windowStart = now; calls = 0; }
  return ++calls <= 30;
}
async function responseJson(response: Response): Promise<unknown> {
  const length = response.headers.get("content-length");
  if (length && Number(length) > 64 * 1024) throw Error("response_too_large");
  const reader = response.body?.getReader();
  if (!reader) throw Error("empty_response");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > 64 * 1024) { await reader.cancel(); throw Error("response_too_large"); }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
function fulfillment(body: Record<string, unknown>): string | null {
  if (body.fulfillment === "pickup") return "Самовывоз: рынок 41-й км МКАД.";
  if (body.fulfillment === "delivery" && typeof body.quote === "string") {
    const q = verifyDelivery(body.quote, process.env.LIST_DELIVERY_SIGNING_KEY ?? "");
    return q ? "Доставка: " + q.address + ". Предварительно: " + q.meters / 1000 + " км, " + q.rubles + " ₽." : null;
  }
  if (body.fulfillment === "manual_delivery" && typeof body.address === "string" && body.address.trim().length >= 8
    && body.address.length <= 240 && !/[\u0000-\u001f\u007f]/u.test(body.address))
    return "Доставка: " + body.address.trim() + ". Стоимость подтвердит менеджер.";
  return null;
}
/** Browser POSTs to this BFF; recovery uses only a server-side platform GET. */
export async function handleSiteIntake(request: Request, recover = false, deps: Dependencies = {}): Promise<Response> {
  const fail = (error: string, status: number) => requestJson({ error }, status);
  try {
    if (request.method !== "POST") return fail("request_rejected", 405);
    const version = siteCheckoutVersion();
    if (!version) return fail("intake_disabled", 503);
    const config = getSitePublicationConfig();
    if (!assertSameOrigin(request, config.origin) || request.headers.has("authorization") || request.headers.has("x-platform-url"))
      return fail("request_rejected", 403);
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json")
      return fail("request_rejected", 415);
    const key = request.headers.get("idempotency-key") ?? "";
    if (!validIntakeKey(key)) return fail("request_rejected", 400);
    if (!allowed(Date.now())) return fail("try_later", 429);
    const headers = { origin: config.origin, "idempotency-key": key, accept: "application/json" };
    const url = new URL("/api/public/site/" + encodeURIComponent(config.publicId) + "/intake" + (recover ? "/receipt" : ""), config.baseUrl);
    const common = { headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) } as const;
    const fetcher = deps.fetcher ?? fetch;
    if (recover) {
      const response = await fetcher(url, { ...common, method: "GET" });
      const data = await responseJson(response);
      if (response.status === 404 && data && typeof data === "object" && "error" in data && data.error === "intake_receipt_not_found")
        return fail("receipt_not_found", 404);
      const receipt = response.ok && parseIntakeReceipt(data, true);
      return receipt ? requestJson(receipt, 200) : fail("intake_unavailable", 503);
    }
    const body = await readRequestBody(request, limit);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("request_rejected", 400);
    const delivery = fulfillment(body as Record<string, unknown>);
    if (!delivery) return fail("quote_required", 422);
    // A stale/unavailable feed never turns into a verified request.
    const catalog = await (deps.catalog ?? getPublicSiteCatalog)().catch(() => null);
    const payload = buildIntakePayload(body, data.products, catalog, version, delivery, findPublishedVariant);
    if (!payload) return fail("request_rejected", 400);
    const response = await fetcher(url, { ...common, method: "POST",
      headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(payload) });
    const result = await responseJson(response);
    const receipt = response.ok && parseIntakeReceipt(result);
    if (receipt) return requestJson(receipt, 200);
    if (response.status === 409) return fail("idempotency_conflict", 409);
    if (response.status === 400) return fail("cart_changed", 422);
    if (response.status === 429) return fail("try_later", 429);
    return fail("intake_unavailable", 503);
  } catch (error) {
    if (error instanceof PublicSiteApiError && (error.status === 400 || error.status === 413))
      return fail("request_rejected", error.status);
    return fail("intake_unavailable", 503);
  }
}
