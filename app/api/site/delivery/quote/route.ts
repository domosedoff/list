import { getSiteDeliveryQuote } from "../../../../../lib/site-delivery-quote";
import { deliveryQuoteOrigin } from "./config";

const maxBytes = 2_048;
const maxAddressChars = 256;
const recent: number[] = [];
const minute = 60_000;
const day = 24 * 60 * minute;
// A single site process admits at most 8 quotes per minute and 50 in a rolling day.
// Restarts and replicas do not share counters: a provider-side hard cap is also needed before rollout.
function takeQuota(): string | null {
  const now = Date.now();
  while (recent.length && recent[0] <= now - day) recent.shift();
  const dailyWait = recent.length >= 50 ? recent[0] + day - now : 0;
  const minutelyWait = recent.length >= 8 ? recent[recent.length - 8] + minute - now : 0;
  const wait = Math.max(dailyWait, minutelyWait);
  if (wait > 0) return String(Math.ceil(wait / 1_000));
  recent.push(now);
  return null;
}

function json(body: object, status: number, retryAfter?: string) {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...(retryAfter ? { "retry-after": retryAfter } : {}),
    },
  });
}

async function readAddress(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let raw = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) return null;
      raw += decoder.decode(value, { stream: true });
    }
    const body: unknown = JSON.parse(raw + decoder.decode());
    if (!body || typeof body !== "object" || Array.isArray(body)
      || !("address" in body) || Object.keys(body).length !== 1 || typeof body.address !== "string"
      || body.address.length > maxAddressChars || /[\u0000-\u001f\u007f]/u.test(body.address)) return null;
    const address = body.address.trim();
    return address.length >= 5 && /\p{L}/u.test(address) && /\d/u.test(address) ? address : null;
  } catch {
    return null;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const origin = deliveryQuoteOrigin();
  if (!origin) return json({ error: "delivery_quote_unavailable" }, 503);
  if (request.headers.get("origin") !== origin) return json({ error: "forbidden" }, 403);
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "unsupported_media_type" }, 415);
  }
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/u.test(length) || Number(length) > maxBytes)) {
    return json({ error: "body_too_large" }, 413);
  }
  const address = await readAddress(request);
  if (!address) return json({ error: "exact_address_required" }, 400);
  const retryAfter = takeQuota();
  if (retryAfter) return json({ error: "rate_limited" }, 429, retryAfter);

  const quote = await getSiteDeliveryQuote(address);
  if (quote.ok) return json({ distanceMeters: quote.distanceMeters, amountKopecks: quote.amountKopecks, currency: "RUB" }, 200);
  return quote.reason === "exact_address_required"
    ? json({ error: quote.reason }, 422)
    : json({ error: "delivery_quote_unavailable" }, 503);
}
