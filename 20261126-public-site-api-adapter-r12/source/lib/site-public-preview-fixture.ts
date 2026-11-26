import type { PublicSiteCatalog } from "./site-public-api";

export type SitePreviewMode = "live" | "synthetic";
export type SitePreviewResponse = { mode: SitePreviewMode; consent_version: string; catalog: PublicSiteCatalog };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function syntheticSitePreview(): SitePreviewResponse {
  const asOf = new Date().toISOString();
  const validUntil = new Date(Date.now() + 60_000).toISOString();
  const state = process.env.LIST_SITE_SYNTHETIC_FEED_STATE;
  if (state === "stale") {
    return { mode: "synthetic", consent_version: "synthetic-preview-v1", catalog: { freshness: "stale", as_of: asOf, valid_until: validUntil, currency: null, items: [] } };
  }
  if (state === "error") throw new Error("synthetic_feed_error");

  return {
    mode: "synthetic",
    consent_version: "synthetic-preview-v1",
    catalog: {
      freshness: "fresh",
      as_of: asOf,
      valid_until: validUntil,
      currency: "RUB",
      items: [{
        sku: "41KM-0015",
        name: "Хвоя · Брусок",
        dimensions: [
          { key: "thickness", value: "50", unit: "mm" },
          { key: "width", value: "50", unit: "mm" },
          { key: "length", value: "3", unit: "m" },
        ],
        quantity: { available: "0.37", precision: 2, unit: "м2" },
        quantity_input: { mode: "base_unit", units: ["м2"], unsupported_unit_behavior: "verification_required" },
        price: { amount_minor: 12345678, amount_rub: "123456.78", currency: "RUB", basis_unit: "м2" },
      }],
    },
  };
}

export function syntheticSiteIntake(body: unknown, key: string): { status: number; body: Record<string, unknown> } {
  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(key)) return { status: 400, body: { error: "idempotency_key_required" } };
  if (!body || typeof body !== "object" || Array.isArray(body)) return { status: 400, body: { error: "invalid_request" } };
  const store = globalThis as typeof globalThis & { __listSiteSyntheticIntakes?: Map<string, { fingerprint: string; receipt: Record<string, unknown> }> };
  const intakes = store.__listSiteSyntheticIntakes ??= new Map();
  const fingerprint = JSON.stringify(body);
  const previous = intakes.get(key);
  if (previous) {
    if (previous.fingerprint !== fingerprint) return { status: 409, body: { error: "idempotency_payload_conflict" } };
    return { status: 200, body: { mode: "synthetic", receipt: { ...previous.receipt, replayed: true } } };
  }

  const items = isRecord(body) && Array.isArray(body.items) ? body.items.filter(isRecord) : [];
  const verification = isRecord(body) && body.purpose === "product_verification_request"
    || items.some((item) => isRecord(item.quantity_input)
    && (item.quantity_input.mode === "manager_verification" || item.quantity_input.unit === "linear_m"));
  const shortage = items.some((item) => isRecord(item.quantity_input) && item.sku === "41KM-0015"
    && item.quantity_input.unit === "м2" && Number(item.quantity_input.quantity) > 0.37);
  const receipt = {
    receipt_id: `synthetic-${crypto.randomUUID()}`,
    replayed: false,
    order_intake_created: true,
    status: verification ? "verification_request_received" : shortage ? "shortage_request_received" : "request_received",
    order_created: false,
    reservation_created: false,
    shortage: verification ? null : shortage,
    verification_required: verification,
  };
  intakes.set(key, { fingerprint, receipt });
  return { status: 200, body: { mode: "synthetic", receipt } };
}

export function syntheticSiteIntakeReceipt(key: string): { status: number; body: Record<string, unknown> } {
  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(key)) return { status: 400, body: { error: "idempotency_key_required" } };
  const store = globalThis as typeof globalThis & { __listSiteSyntheticIntakes?: Map<string, { fingerprint: string; receipt: Record<string, unknown> }> };
  const receipt = store.__listSiteSyntheticIntakes?.get(key)?.receipt;
  if (!receipt) return { status: 404, body: { error: "intake_receipt_not_found" } };
  return { status: 200, body: { mode: "synthetic", receipt: { ...receipt, replayed: true, receipt_recovered: true } } };
}

