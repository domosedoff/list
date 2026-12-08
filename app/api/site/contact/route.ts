import { contactPolicyVersion } from "../../../contacts/contact-version";
import { assertSameOrigin, getSitePublicationConfig, readRequestBody, requestJson } from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const version = contactPolicyVersion();
  if (!version) return requestJson({ error: "contact_disabled" }, 503);
  try {
    const config = getSitePublicationConfig();
    if (!assertSameOrigin(request, config.origin)) return requestJson({ error: "request_rejected" }, 403);
    if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json")
      return requestJson({ error: "request_rejected" }, 415);
    const key = request.headers.get("idempotency-key") ?? "";
    if (!/^[\w-]{16,128}$/u.test(key)) return requestJson({ error: "request_rejected" }, 400);
    const body = await readRequestBody(request, 8 * 1024) as Record<string, unknown> | null;
    if (!body || body.website || body.consentAccepted !== true || body.consentVersion !== version ||
        typeof body.name !== "string" || !body.name.trim() || body.name.length > 120 ||
        typeof body.phone !== "string" || !/^\+?[\d ()-]{10,24}$/u.test(body.phone) ||
        typeof body.message !== "string" || !body.message.trim() || body.message.length > 1000)
      return requestJson({ error: "request_rejected" }, 400);
    const url = new URL("/api/public/site/" + config.publicId + "/intake", config.baseUrl);
    const result = await fetch(url, { method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { origin: config.origin, "idempotency-key": key, "content-type": "application/json" },
      body: JSON.stringify({ purpose: "contact_request", display_name: body.name.trim(), phone: body.phone.trim(),
        message: body.message.trim(), lines: [], consent: { accepted: true, policy_version: version } }),
    });
    if (result.status === 409 || result.status === 400) return requestJson({ error: "request_rejected" }, result.status);
    if (result.status === 429) return requestJson({ error: "try_later" }, 429);
    if (!result.ok) return requestJson({ error: "contact_unavailable" }, 503);
    const receipt = await result.json();
    if (receipt?.order_intake_created !== true || typeof receipt.receipt_id !== "string" ||
        !/^[\w-]{24}$/u.test(receipt.receipt_id)) return requestJson({ error: "contact_unavailable" }, 503);
    return requestJson({ receipt: receipt.receipt_id }, 200);
  } catch { return requestJson({ error: "contact_unavailable" }, 503); }
}
