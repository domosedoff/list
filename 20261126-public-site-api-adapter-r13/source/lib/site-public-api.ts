/** Server-only adapter pinned to the reviewed platform r10 contract; live use remains disabled by default. */

const CONTRACT_VERSION = "site-publication-crm-catalog-mapping-20261126-r10";
const RELEASE_MANIFEST_SHA256 = "564e7e6f5a6bf350e17096e5fd068616887e295f1635068b5affc308d83b473c";
const API_CONTRACT_SHA256 = "0d32a80ad6813c84d4547d530432fa252cb11e3b1af5408f81c6e7799786cf96";
const MAPPING_CONTRACT_SHA256 = "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7";
const CONTRACT_ACK = `${CONTRACT_VERSION}@${RELEASE_MANIFEST_SHA256}@${API_CONTRACT_SHA256}@${MAPPING_CONTRACT_SHA256}`;
const RESPONSE_LIMIT = 2 * 1024 * 1024;

export type PublicSiteDimension = { key: string; value: string; unit: string };

export type PublicSiteCatalogItem = {
  sku: string;
  name: string;
  dimensions: PublicSiteDimension[];
  quantity: { available: string; precision: number; unit: string };
  quantity_input: { mode: "base_unit"; units: string[]; unsupported_unit_behavior: "verification_required" };
  price: { amount_minor: number; amount_rub: string; currency: string; basis_unit: string };
};

export type PublicSiteCatalog = {
  freshness: "fresh" | "stale";
  as_of: string | null;
  valid_until: string | null;
  currency: string | null;
  items: PublicSiteCatalogItem[];
};

export type PublicSiteIntakeDraft = {
  purpose?: "product_request" | "product_verification_request" | "contact_request";
  contact: { name: string; phone?: string; email?: string };
  consent: { accepted: true; version: string };
  message?: string;
  items: Array<Record<string, unknown>>;
};

type PlatformRequestedOptions = { finish?: string; color?: string; grade?: string };
type PlatformVerificationAttribute = { key: string; value: string; unit?: string };
type PlatformSiteLine =
  | { sku: string; quantity: string; unit: string; requested_options?: PlatformRequestedOptions }
  | { site_sku: string; display_name?: string; attributes?: PlatformVerificationAttribute[]; quantity: string; unit: string; requested_options?: PlatformRequestedOptions };

type PlatformSiteIntake = {
  purpose: "product_request" | "product_verification_request" | "contact_request";
  display_name: string;
  phone?: string;
  email?: string;
  message?: string;
  consent: { accepted: true; policy_version: string };
  lines: PlatformSiteLine[];
  website: "";
};

export type PublicSiteIntakeReceipt = {
  receipt_id: string;
  replayed: boolean;
  order_intake_created: true;
  status: "request_received" | "shortage_request_received" | "verification_request_received";
  order_created: false;
  reservation_created: false;
  shortage: boolean | null;
  verification_required: boolean;
  receipt_recovered?: true;
};

export class PublicSiteApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number = 503) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

type ApiConfig = { baseUrl: URL; publicId: string; origin: string; consentVersion: string | null; maxFeedAgeSeconds: number | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= max ? normalized : null;
}

function nullableText(value: unknown, max: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  return text(value, max);
}

function decimalString(value: unknown, precision = 9, allowZero = false): string | null {
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!/^\d+(?:\.\d+)?$/.test(raw) || raw.length > 40) return null;
  const [whole, fraction = ""] = raw.split(".");
  if (fraction.length > precision) return null;
  const atoms = BigInt(whole) * (BigInt(10) ** BigInt(precision))
    + BigInt((fraction + "0".repeat(precision)).slice(0, precision) || "0");
  if ((allowZero ? atoms < BigInt(0) : atoms <= BigInt(0)) || atoms > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return raw;
}

function parseDimensions(value: unknown): PublicSiteDimension[] {
  if (!Array.isArray(value) || value.length > 12) throw new PublicSiteApiError("invalid_upstream_response", 502);
  const seen = new Set<string>();
  return value.map((raw) => {
    if (!isRecord(raw)) throw new PublicSiteApiError("invalid_upstream_response", 502);
    const key = text(raw.key, 64)?.toLowerCase();
    const unit = text(raw.unit, 32);
    const valueText = typeof raw.value === "number" && Number.isFinite(raw.value) ? String(raw.value) : text(raw.value, 40);
    if (!key || !/^[\p{L}][\p{L}\p{N}_-]*$/u.test(key) || seen.has(key)
      || !unit || !valueText || !decimalString(valueText, 9, true)) {
      throw new PublicSiteApiError("invalid_upstream_response", 502);
    }
    seen.add(key);
    return { key, value: valueText, unit };
  });
}

function minorToRubles(amountMinor: number): string {
  return `${Math.floor(amountMinor / 100)}.${String(amountMinor % 100).padStart(2, "0")}`;
}

function getConfig(requireConsent = false): ApiConfig {
  if (process.env.LIST_SITE_API_ENABLED !== "true" || process.env.LIST_SITE_API_CONTRACT_VERSION !== CONTRACT_ACK) {
    throw new PublicSiteApiError("integration_disabled");
  }

  const rawBase = process.env.LIST_SITE_API_BASE_URL;
  const publicId = text(process.env.LIST_SITE_PUBLIC_ID, 128);
  const rawOrigin = process.env.LIST_SITE_ORIGIN;
  const consentVersion = text(process.env.LIST_SITE_CONSENT_VERSION, 80);
  const rawMaxFeedAge = process.env.LIST_SITE_MAX_FEED_AGE_SECONDS;
  const maxFeedAgeSeconds = rawMaxFeedAge && /^\d+$/.test(rawMaxFeedAge) ? Number(rawMaxFeedAge) : null;
  if (!rawBase || !rawOrigin || !publicId || (requireConsent && !consentVersion) || !/^[A-Za-z0-9_-]+$/.test(publicId)) {
    throw new PublicSiteApiError("integration_not_configured");
  }
  if (maxFeedAgeSeconds === null || !Number.isSafeInteger(maxFeedAgeSeconds) || maxFeedAgeSeconds < 1 || maxFeedAgeSeconds > 300) {
    throw new PublicSiteApiError("integration_not_configured");
  }

  let baseUrl: URL;
  let siteOrigin: URL;
  try {
    baseUrl = new URL(rawBase);
    siteOrigin = new URL(rawOrigin);
  } catch {
    throw new PublicSiteApiError("integration_not_configured");
  }
  const localHttp = baseUrl.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(baseUrl.hostname);
  const localOriginHttp = siteOrigin.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(siteOrigin.hostname);
  if ((baseUrl.protocol !== "https:" && !localHttp) || baseUrl.username || baseUrl.password
    || (siteOrigin.protocol !== "https:" && !localOriginHttp) || siteOrigin.username || siteOrigin.password
    || siteOrigin.pathname !== "/" || siteOrigin.search || siteOrigin.hash || rawOrigin !== siteOrigin.origin) {
    throw new PublicSiteApiError("integration_not_configured");
  }
  return { baseUrl, publicId, origin: siteOrigin.origin, consentVersion, maxFeedAgeSeconds };
}

function endpoint(config: ApiConfig, resource: "catalog" | "intake" | "intake/receipt"): URL {
  return new URL("/api/public/site/" + encodeURIComponent(config.publicId) + "/" + resource, config.baseUrl);
}

async function readJsonLimited(response: Response, limit: number): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new PublicSiteApiError("invalid_upstream_response", 502);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new PublicSiteApiError("upstream_response_too_large", 502);
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }
}

const UPSTREAM_ERROR_STATUSES: Record<string, number> = {
  invalid_request: 400, invalid_purpose: 400, invalid_website_stage: 400, consent_required: 400, contact_required: 400,
  invalid_email: 400, invalid_lines: 400, lines_required: 400, duplicate_sku: 400,
  invalid_quantity: 400, invalid_quantity_precision: 400, sku_not_published: 400,
  origin_not_allowed: 403, publication_not_found: 404, method_not_allowed: 405, idempotency_payload_conflict: 409,
  intake_receipt_not_found: 404,
  json_required: 415, https_required: 426, rate_limited: 429,
  client_address_unavailable: 503, publication_mapping_unavailable: 503,
  publication_mapping_ambiguous: 503, catalog_unavailable: 503,
  approved_price_unavailable: 503, catalog_snapshot_stale: 503, publication_unavailable: 503,
};

async function throwUpstreamError(response: Response): Promise<never> {
  let code = "upstream_unavailable";
  try {
    const payload = await readJsonLimited(response, 8 * 1024);
    if (isRecord(payload) && typeof payload.error === "string" && Object.hasOwn(UPSTREAM_ERROR_STATUSES, payload.error)) {
      code = payload.error;
    }
  } catch {
    // Never expose an unbounded or malformed upstream error body.
  }
  throw new PublicSiteApiError(code, UPSTREAM_ERROR_STATUSES[code] ?? 503);
}

async function upstreamJson(url: URL, init: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      credentials: "omit",
      redirect: "manual",
      signal: controller.signal,
      headers: { accept: "application/json", ...init.headers },
    });
    if (!response.ok || response.status >= 300) await throwUpstreamError(response);
    return await readJsonLimited(response, RESPONSE_LIMIT);
  } catch (error) {
    if (error instanceof PublicSiteApiError) throw error;
    throw new PublicSiteApiError("upstream_unavailable", 503);
  } finally {
    clearTimeout(timeout);
  }
}

function staleCatalog(asOf: string | null = null, validUntil: string | null = null, currency: string | null = null): PublicSiteCatalog {
  return { freshness: "stale", as_of: asOf, valid_until: validUntil, currency, items: [] };
}

function parseCatalog(value: unknown, maxFeedAgeSeconds: number): PublicSiteCatalog {
  if (!isRecord(value) || value.ok !== true) throw new PublicSiteApiError("invalid_upstream_response", 502);
  const asOf = text(value.as_of, 80);
  const validUntil = text(value.valid_until, 80);
  const currency = text(value.currency, 3);
  if (!asOf || !validUntil || currency !== "RUB") {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }
  const asOfMs = Date.parse(asOf);
  const validUntilMs = Date.parse(validUntil);
  if (!Number.isFinite(asOfMs) || !Number.isFinite(validUntilMs)) {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }
  const now = Date.now();
  const ttlMs = validUntilMs - asOfMs;
  if (asOfMs > now + 60_000 || now - asOfMs > maxFeedAgeSeconds * 1000
    || validUntilMs <= now || ttlMs < 10_000 || ttlMs > 300_000) {
    return staleCatalog(asOf, validUntil, currency);
  }
  if (!Array.isArray(value.items) || value.items.length > 1000) {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }

  const seenSkus = new Set<string>();
  const items: PublicSiteCatalogItem[] = value.items.map((raw) => {
    if (!isRecord(raw) || !isRecord(raw.quantity) || !isRecord(raw.quantity_input) || !isRecord(raw.price)) {
      throw new PublicSiteApiError("invalid_upstream_response", 502);
    }
    const sku = text(raw.sku, 120);
    const name = text(raw.name, 240);
    const dimensions = parseDimensions(raw.dimensions);
    const quantityUnit = text(raw.quantity.unit, 40);
    const precision = raw.quantity.precision;
    const available = typeof raw.quantity.available === "string"
      ? decimalString(raw.quantity.available, Number.isInteger(precision) ? precision as number : -1, true) : null;
    const amountMinor = raw.price.amount_minor;
    const priceCurrency = text(raw.price.currency, 3);
    const basisUnit = text(raw.price.basis_unit, 40);
    const inputUnits = Array.isArray(raw.quantity_input.units)
      ? raw.quantity_input.units.map((unit) => text(unit, 40)) : null;
    if (!sku || !/^[A-Za-z0-9._:-]+$/.test(sku) || !name || !quantityUnit
      || seenSkus.has(sku)
      || !Number.isInteger(precision) || (precision as number) < 0 || (precision as number) > 9 || !available
      || raw.quantity_input.mode !== "base_unit" || raw.quantity_input.unsupported_unit_behavior !== "verification_required"
      || !inputUnits || inputUnits.length < 1 || inputUnits.length > 8 || inputUnits.some((unit) => !unit)
      || !inputUnits.includes(quantityUnit) || !Number.isSafeInteger(amountMinor) || (amountMinor as number) < 0
      || priceCurrency !== currency || basisUnit !== quantityUnit) {
      throw new PublicSiteApiError("invalid_upstream_response", 502);
    }
    seenSkus.add(sku);
    return {
      sku, name, dimensions,
      quantity: { available, precision: precision as number, unit: quantityUnit },
      quantity_input: { mode: "base_unit", units: inputUnits as string[], unsupported_unit_behavior: "verification_required" },
      price: { amount_minor: amountMinor as number, amount_rub: minorToRubles(amountMinor as number), currency, basis_unit: basisUnit },
    };
  });

  return { freshness: "fresh", as_of: asOf, valid_until: validUntil, currency, items };
}

export async function getPublicSiteCatalog(): Promise<PublicSiteCatalog> {
  const config = getConfig();
  try {
    const value = await upstreamJson(endpoint(config, "catalog"), { method: "GET", headers: { origin: config.origin } });
    return parseCatalog(value, config.maxFeedAgeSeconds!);
  } catch (error) {
    if (error instanceof PublicSiteApiError && error.code === "catalog_snapshot_stale") return staleCatalog();
    throw error;
  }
}

export async function readIntakeRequest(request: Request, limit = 32 * 1024): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new PublicSiteApiError("invalid_request", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new PublicSiteApiError("request_too_large", 413);
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new PublicSiteApiError("invalid_request", 400);
  }
}

function normalizeIntake(value: unknown, consentVersion: string): PlatformSiteIntake {
  if (!isRecord(value) || !isRecord(value.contact) || !isRecord(value.consent) || !Array.isArray(value.items)) {
    throw new PublicSiteApiError("invalid_request", 400);
  }
  const name = text(value.contact.name, 120);
  const phone = nullableText(value.contact.phone, 40);
  const email = nullableText(value.contact.email, 254);
  const message = nullableText(value.message, 2000);
  const purpose = value.purpose === undefined ? (value.items.length ? "product_request" : "contact_request") : value.purpose;
  if (!name || (!phone && !email) || (value.contact.phone !== undefined && value.contact.phone !== "" && !phone)
    || (value.contact.email !== undefined && value.contact.email !== "" && !email)
    || (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    || (purpose !== "product_request" && purpose !== "product_verification_request" && purpose !== "contact_request")
    || (purpose === "product_request" && (value.items.length < 1 || value.items.length > 20))
    || (purpose === "product_verification_request" && (value.items.length < 1 || value.items.length > 20))
    || (purpose === "contact_request" && value.items.length !== 0)
    || value.consent.accepted !== true || value.consent.version !== consentVersion
    || (value.message !== undefined && value.message !== "" && !message)) {
    throw new PublicSiteApiError("invalid_request", 400);
  }

  const lines: PlatformSiteLine[] = value.items.map((raw) => {
    if (!isRecord(raw)) throw new PublicSiteApiError("invalid_request", 400);
    const quantitySource = purpose === "product_verification_request"
      ? raw.quantity
      : isRecord(raw.quantity_input) ? raw.quantity_input.quantity : undefined;
    const quantity = decimalString(quantitySource);
    const unit = text(purpose === "product_verification_request"
      ? raw.unit
      : isRecord(raw.quantity_input) ? raw.quantity_input.unit : undefined, 40);
    const rawOptions = raw.requested_options;
    let requestedOptions: PlatformRequestedOptions | undefined;
    if (rawOptions !== undefined) {
      if (!isRecord(rawOptions)) throw new PublicSiteApiError("invalid_request", 400);
      const finish = nullableText(rawOptions.finish, 80);
      const color = nullableText(rawOptions.color, 80);
      const grade = nullableText(rawOptions.grade, 80);
      if ((rawOptions.finish !== undefined && rawOptions.finish !== "" && !finish)
        || (rawOptions.color !== undefined && rawOptions.color !== "" && !color)
        || (rawOptions.grade !== undefined && rawOptions.grade !== "" && !grade)
        || Object.keys(rawOptions).some((key) => !["finish", "color", "grade"].includes(key))) {
        throw new PublicSiteApiError("invalid_request", 400);
      }
      const options = { ...(finish ? { finish } : {}), ...(color ? { color } : {}), ...(grade ? { grade } : {}) };
      if (Object.keys(options).length) requestedOptions = options;
    }
    if (!unit || !quantity) throw new PublicSiteApiError("invalid_request", 400);

    if (purpose === "product_verification_request") {
      const siteSku = text(raw.site_sku, 80);
      const displayName = nullableText(raw.display_name, 160);
      const rawAttributes = raw.attributes === undefined ? [] : raw.attributes;
      if (!siteSku || !Array.isArray(rawAttributes) || rawAttributes.length > 12
        || (raw.display_name !== undefined && raw.display_name !== "" && !displayName)) {
        throw new PublicSiteApiError("invalid_request", 400);
      }
      const attributes = rawAttributes.map((attribute): PlatformVerificationAttribute => {
        if (!isRecord(attribute)) throw new PublicSiteApiError("invalid_request", 400);
        const key = text(attribute.key, 64);
        const attributeValue = text(attribute.value, 160);
        const attributeUnit = nullableText(attribute.unit, 32);
        if (!key || !attributeValue || (attribute.unit !== undefined && attribute.unit !== "" && !attributeUnit)) {
          throw new PublicSiteApiError("invalid_request", 400);
        }
        return { key, value: attributeValue, ...(attributeUnit ? { unit: attributeUnit } : {}) };
      });
      return {
        site_sku: siteSku,
        ...(displayName ? { display_name: displayName } : {}),
        ...(attributes.length ? { attributes } : {}),
        quantity,
        unit,
        ...(requestedOptions ? { requested_options: requestedOptions } : {}),
      };
    }

    const sku = text(raw.sku, 120);
    if (!sku || !/^[A-Za-z0-9._:-]+$/.test(sku) || !isRecord(raw.quantity_input)) {
      throw new PublicSiteApiError("invalid_request", 400);
    }
    const mode = raw.quantity_input.mode;
    if ((mode !== "base_unit" && mode !== "manager_verification")
      || (mode === "base_unit" && unit === "linear_m")
      || (mode === "manager_verification" && unit !== "linear_m")) {
      throw new PublicSiteApiError("invalid_request", 400);
    }
    return { sku, quantity, unit, ...(requestedOptions ? { requested_options: requestedOptions } : {}) };
  });

  return {
    purpose: purpose as PlatformSiteIntake["purpose"],
    display_name: name,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    ...(message ? { message } : {}),
    consent: { accepted: true, policy_version: consentVersion },
    lines,
    website: "",
  };
}

function parseReceipt(value: unknown, recovered = false): PublicSiteIntakeReceipt {
  const receiptStateMatches = isRecord(value) && (
    (value.status === "request_received" && value.shortage === false && value.verification_required === false)
    || (value.status === "shortage_request_received" && value.shortage === true && value.verification_required === false)
    || (value.status === "verification_request_received" && value.shortage === null && value.verification_required === true)
  );
  if (!isRecord(value) || value.ok !== true || value.order_intake_created !== true || !text(value.receipt_id, 128)
    || typeof value.replayed !== "boolean" || !receiptStateMatches
    || value.order_created !== false || value.reservation_created !== false
    || (recovered && (value.receipt_recovered !== true || value.replayed !== true))) {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }
  return {
    receipt_id: value.receipt_id as string,
    replayed: value.replayed,
    order_intake_created: true,
    status: value.status as PublicSiteIntakeReceipt["status"],
    order_created: false,
    reservation_created: false,
    shortage: value.shortage as boolean | null,
    verification_required: value.verification_required as boolean,
    ...(recovered ? { receipt_recovered: true as const } : {}),
  };
}

function validIdempotencyKey(key: string | null): key is string {
  return Boolean(key && key.length >= 16 && key.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(key));
}

export async function submitPublicSiteIntake(value: unknown, idempotencyKey: string | null): Promise<PublicSiteIntakeReceipt> {
  const config = getConfig(true);
  if (!validIdempotencyKey(idempotencyKey)) throw new PublicSiteApiError("idempotency_key_required", 400);
  const payload = normalizeIntake(value, config.consentVersion!);
  const result = await upstreamJson(endpoint(config, "intake"), {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": idempotencyKey, origin: config.origin },
    body: JSON.stringify(payload),
  });
  return parseReceipt(result);
}

export async function recoverPublicSiteIntakeReceipt(idempotencyKey: string | null): Promise<PublicSiteIntakeReceipt | null> {
  const config = getConfig();
  if (!validIdempotencyKey(idempotencyKey)) throw new PublicSiteApiError("idempotency_key_required", 400);
  try {
    const value = await upstreamJson(endpoint(config, "intake/receipt"), {
      method: "GET",
      headers: { "idempotency-key": idempotencyKey, origin: config.origin },
    });
    return parseReceipt(value, true);
  } catch (error) {
    if (error instanceof PublicSiteApiError && error.code === "intake_receipt_not_found") return null;
    throw error;
  }
}

export function assertSiteOrigin(request: Request, allowSameOriginReferer = false): void {
  const expected = process.env.LIST_SITE_ORIGIN;
  const received = request.headers.get("origin")
    || (allowSameOriginReferer ? request.headers.get("referer") : null);
  if (!expected || !received) throw new PublicSiteApiError("origin_not_allowed", 403);
  try {
    if (new URL(expected).origin !== new URL(received).origin
      || (request.headers.get("sec-fetch-site") === "cross-site")) {
      throw new PublicSiteApiError("origin_not_allowed", 403);
    }
  } catch (error) {
    if (error instanceof PublicSiteApiError) throw error;
    throw new PublicSiteApiError("origin_not_allowed", 403);
  }
}

export function publicSiteError(error: unknown): { status: number; code: string } {
  if (error instanceof PublicSiteApiError) return { status: error.status, code: error.code };
  return { status: 503, code: "public_site_api_unavailable" };
}
