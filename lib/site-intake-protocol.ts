import type { SiteVariant, findPublishedVariant } from "./site-checkout";
import type { PublicSiteCatalog } from "./site-public-api";

export const INTAKE_REFERENCE = "site-publication-crm-catalog-mapping-20261126-r10@564e7e6f5a6bf350e17096e5fd068616887e295f1635068b5affc308d83b473c@0d32a80ad6813c84d4547d530432fa252cb11e3b1af5408f81c6e7799786cf96@7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7";
export const MAX_INTAKE_LINES = 20;
export const validIntakeKey = (key: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(key);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function bounded(v: unknown, limit: number): string | null {
  if (typeof v !== "string" || v.length > limit || /[\u0000-\u001f\u007f]/u.test(v)) return null;
  return v.trim();
}
export type IntakeProduct = SiteVariant & { title: string; grade?: string | null; species?: string | null };
type Options = { finish?: string; color?: string; grade?: string };
export type IntakeLine = { sku: string; quantity: string; unit: string; requested_options?: Options };

function options(value: unknown): Options | null {
  if (value === undefined) return {};
  if (!record(value) || Object.keys(value).some(k => !["finish", "color", "grade"].includes(k))) return null;
  const result: Options = {};
  for (const key of ["finish", "color", "grade"] as const) {
    if (value[key] === undefined) continue;
    const text = bounded(value[key], 80);
    if (text === null) return null;
    if (text) result[key] = text;
  }
  return result;
}
function attributes(product: IntakeProduct) {
  const match = product.dimensions?.match(/^\s*(\d+(?:[.,]\d+)?)\s*[×xх]\s*(\d+(?:[.,]\d+)?)\s*(?:мм|mm)\s*$/iu);
  if (product.kind !== "timber" || !match || !product.lengthM || !Number.isFinite(product.lengthM)) return [];
  return [
    { key: "thickness", value: match[1].replace(",", "."), unit: "mm" },
    { key: "width", value: match[2].replace(",", "."), unit: "mm" },
    { key: "length", value: String(product.lengthM), unit: "m" },
  ];
}
export function buildIntakePayload(input: unknown, products: readonly IntakeProduct[], catalog: PublicSiteCatalog | null, version: string, fulfillment: string, matchVariant: typeof findPublishedVariant) {
  if (!record(input) || input.consentAccepted !== true || input.consentVersion !== version || input.website) return null;
  const name = bounded(input.name, 120), phone = bounded(input.phone, 24);
  const comment = input.comment === undefined || input.comment === null ? "" : bounded(input.comment, 600);
  if (!name || !phone || !/^\+?[\d\s()-]{10,24}$/u.test(phone) || comment === null
    || !Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > MAX_INTAKE_LINES) return null;
  const lines: IntakeLine[] = [], seen = new Set<string>();
  for (const raw of input.lines) {
    if (!record(raw)) return null;
    const sku = bounded(raw.sku, 120), unit = bounded(raw.unit, 32), quantity = bounded(raw.quantity, 32);
    const opts = options(raw.requested_options);
    if (!sku || !unit || !quantity || !/^\d{1,15}(?:\.\d{1,9})?$/u.test(quantity)
      || Number(quantity) <= 0 || !opts || seen.has(sku)) return null;
    const matching = products.filter(p => p.sku === sku);
    if (matching.length !== 1) return null;
    seen.add(sku);
    lines.push({ sku, quantity, unit, requested_options: opts });
  }
  const fresh = catalog?.freshness === "fresh" && !!catalog.valid_until && Date.parse(catalog.valid_until) > Date.now();
  const verified = fresh && lines.every(line => {
    const product = products.find(p => p.sku === line.sku)!;
    const item = matchVariant(catalog!.items, product);
    return !!item && item.price.basis_unit === line.unit && (product.kind === "timber" || Number.isSafeInteger(Number(line.quantity)));
  });
  const message = fulfillment + (comment ? "\nКомментарий: " + comment : "");
  return {
    purpose: verified ? "product_request" : "product_verification_request",
    display_name: name, phone, message, consent: { accepted: true, policy_version: version },
    lines: verified ? lines : lines.map(line => {
      const product = products.find(p => p.sku === line.sku)!;
      return { site_sku: line.sku, display_name: product.title, attributes: attributes(product),
        quantity: line.quantity, unit: line.unit, requested_options: line.requested_options };
    }),
  };
}

export function parseIntakeReceipt(value: unknown, recovered = false) {
  if (!record(value) || value.ok !== true || value.order_intake_created !== true || value.order_created !== false
    || value.reservation_created !== false || typeof value.replayed !== "boolean"
    || typeof value.receipt_id !== "string" || !/^[A-Za-z0-9_-]{24}$/u.test(value.receipt_id)
    || !["request_received", "shortage_request_received", "verification_request_received"].includes(String(value.status))
    || !(value.shortage === null || typeof value.shortage === "boolean") || typeof value.verification_required !== "boolean"
    || (recovered && (value.receipt_recovered !== true || value.replayed !== true))) return null;
  return { receipt: value.receipt_id, replayed: value.replayed, status: value.status };
}
