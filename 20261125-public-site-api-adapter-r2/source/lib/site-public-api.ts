/** Server-only adapter for the proposed public site API. Keep disabled until the platform contract is frozen. */

const CONTRACT_VERSION = "public-site-v1";
const RESPONSE_LIMIT = 2 * 1024 * 1024;

export type PublicSiteCatalogItem = {
  sku: string;
  dimensions: string | null;
  length_m: number | null;
  grade: string | null;
  base_unit: string;
  price: { amount: number; currency: string; unit: string; status: "confirmed" } | null;
  sellable_quantity: { quantity: number; unit: string } | null;
};

export type PublicSiteCatalog = {
  schema_version: typeof CONTRACT_VERSION;
  freshness: "fresh" | "stale";
  as_of: string;
  items: PublicSiteCatalogItem[];
};

export type PublicSiteIntakeDraft = {
  contact: { name: string; phone: string; email?: string };
  consent: { accepted: true; version: string };
  items: Array<{
    sku: string;
    dimensions: string | null;
    length_m: number | null;
    length_label: string | null;
    grade: string | null;
    quantity_input: {
      mode: "base_unit" | "manager_verification";
      quantity: number;
      unit: string;
      rounded_quantity?: number;
      board_count?: number;
    };
    finishes: string[];
    color: string;
  }>;
};

export type PublicSiteIntakeReceipt = {
  schema_version: "public-site-intake-v1";
  status: "created" | "existing" | "manager_review";
  crm_deal: "created" | "existing";
};

export class PublicSiteApiError extends Error {
  constructor(readonly code: string, readonly status: number = 503) {
    super(code);
  }
}

type ApiConfig = { baseUrl: URL; publicId: string; consentVersion: string | null; maxFeedAgeSeconds: number | null };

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

function finiteNumber(value: unknown, min = 0): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min ? value : null;
}

function nullablePositiveNumber(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  return finiteNumber(value, Number.MIN_VALUE);
}

function getConfig(requireConsent = false): ApiConfig {
  if (process.env.LIST_SITE_API_ENABLED !== "true" || process.env.LIST_SITE_API_CONTRACT_VERSION !== "reviewed-v1") {
    throw new PublicSiteApiError("integration_disabled");
  }

  const rawBase = process.env.LIST_SITE_API_BASE_URL;
  const publicId = text(process.env.LIST_SITE_PUBLIC_ID, 128);
  const consentVersion = text(process.env.LIST_SITE_CONSENT_VERSION, 80);
  const rawMaxFeedAge = process.env.LIST_SITE_MAX_FEED_AGE_SECONDS;
  const maxFeedAgeSeconds = rawMaxFeedAge && /^\d+$/.test(rawMaxFeedAge) ? Number(rawMaxFeedAge) : null;
  if (!rawBase || !publicId || (requireConsent && !consentVersion) || !/^[A-Za-z0-9_-]+$/.test(publicId)) {
    throw new PublicSiteApiError("integration_not_configured");
  }
  if (maxFeedAgeSeconds !== null && (!Number.isSafeInteger(maxFeedAgeSeconds) || maxFeedAgeSeconds < 1)) {
    throw new PublicSiteApiError("integration_not_configured");
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(rawBase);
  } catch {
    throw new PublicSiteApiError("integration_not_configured");
  }
  const localHttp = baseUrl.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(baseUrl.hostname);
  if ((baseUrl.protocol !== "https:" && !localHttp) || baseUrl.username || baseUrl.password) {
    throw new PublicSiteApiError("integration_not_configured");
  }
  return { baseUrl, publicId, consentVersion, maxFeedAgeSeconds };
}

function endpoint(config: ApiConfig, resource: "catalog" | "intake"): URL {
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
    if (!response.ok || response.status >= 300) {
      await response.body?.cancel();
      throw new PublicSiteApiError("upstream_unavailable", 503);
    }
    return await readJsonLimited(response, RESPONSE_LIMIT);
  } catch (error) {
    if (error instanceof PublicSiteApiError) throw error;
    throw new PublicSiteApiError("upstream_unavailable", 503);
  } finally {
    clearTimeout(timeout);
  }
}

function parseCatalog(value: unknown, maxFeedAgeSeconds: number): PublicSiteCatalog {
  if (!isRecord(value) || value.schema_version !== CONTRACT_VERSION) {
    throw new PublicSiteApiError("unsupported_upstream_contract", 502);
  }
  const freshness = value.freshness;
  const asOf = text(value.as_of, 80);
  if ((freshness !== "fresh" && freshness !== "stale") || !asOf || !Number.isFinite(Date.parse(asOf))) {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }
  const ageSeconds = (Date.now() - Date.parse(asOf)) / 1000;
  if (freshness === "stale" || ageSeconds < -60 || ageSeconds > maxFeedAgeSeconds) {
    return { schema_version: CONTRACT_VERSION, freshness: "stale", as_of: asOf, items: [] };
  }
  if (!Array.isArray(value.items) || value.items.length > 1000) {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }

  const items: PublicSiteCatalogItem[] = value.items.map((raw) => {
    if (!isRecord(raw)) throw new PublicSiteApiError("invalid_upstream_response", 502);
    const sku = text(raw.sku, 120);
    const baseUnit = text(raw.base_unit, 40);
    const dimensions = nullableText(raw.dimensions, 120);
    const length = nullablePositiveNumber(raw.length_m);
    const grade = nullableText(raw.grade, 80);
    if (!sku || !/^[A-Za-z0-9._:-]+$/.test(sku) || !baseUnit
      || (raw.dimensions !== undefined && raw.dimensions !== null && raw.dimensions !== "" && !dimensions)
      || (raw.length_m !== undefined && raw.length_m !== null && length === null)
      || (raw.grade !== undefined && raw.grade !== null && raw.grade !== "" && !grade)) {
      throw new PublicSiteApiError("invalid_upstream_response", 502);
    }

    let price: PublicSiteCatalogItem["price"] = null;
    if (raw.price !== null && raw.price !== undefined) {
      if (!isRecord(raw.price)) throw new PublicSiteApiError("invalid_upstream_response", 502);
      const amount = finiteNumber(raw.price.amount);
      const currency = text(raw.price.currency, 12);
      const unit = text(raw.price.unit, 40);
      if (raw.price.status === "confirmed" && amount !== null && currency && unit === baseUnit) {
        price = { amount, currency, unit, status: "confirmed" };
      }
    }

    let sellableQuantity: PublicSiteCatalogItem["sellable_quantity"] = null;
    if (raw.sellable_quantity !== null && raw.sellable_quantity !== undefined) {
      if (!isRecord(raw.sellable_quantity)) throw new PublicSiteApiError("invalid_upstream_response", 502);
      const quantity = finiteNumber(raw.sellable_quantity.quantity);
      const unit = text(raw.sellable_quantity.unit, 40);
      if (quantity !== null && unit === baseUnit) sellableQuantity = { quantity, unit };
    }
    return { sku, dimensions, length_m: length, grade, base_unit: baseUnit, price, sellable_quantity: sellableQuantity };
  });

  return { schema_version: CONTRACT_VERSION, freshness, as_of: asOf, items };
}

export async function getPublicSiteCatalog(): Promise<PublicSiteCatalog> {
  const config = getConfig();
  if (config.maxFeedAgeSeconds === null) throw new PublicSiteApiError("integration_not_configured");
  const value = await upstreamJson(endpoint(config, "catalog"), { method: "GET" });
  return parseCatalog(value, config.maxFeedAgeSeconds);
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

function normalizeIntake(value: unknown, consentVersion: string): PublicSiteIntakeDraft {
  if (!isRecord(value) || !isRecord(value.contact) || !isRecord(value.consent) || !Array.isArray(value.items)) {
    throw new PublicSiteApiError("invalid_request", 400);
  }
  const name = text(value.contact.name, 120);
  const phone = text(value.contact.phone, 40);
  const email = value.contact.email === undefined ? undefined : text(value.contact.email, 254);
  if (!name || !phone || (value.contact.email !== undefined && !email)
    || (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    || value.consent.accepted !== true || value.consent.version !== consentVersion
    || value.items.length < 1 || value.items.length > 50) {
    throw new PublicSiteApiError("invalid_request", 400);
  }

  const items = value.items.map((raw) => {
    if (!isRecord(raw) || !isRecord(raw.quantity_input)) throw new PublicSiteApiError("invalid_request", 400);
    const sku = text(raw.sku, 120);
    const dimensions = nullableText(raw.dimensions, 120);
    const length = nullablePositiveNumber(raw.length_m);
    const lengthLabel = nullableText(raw.length_label, 80);
    const grade = nullableText(raw.grade, 80);
    const mode = raw.quantity_input.mode;
    const quantity = finiteNumber(raw.quantity_input.quantity, Number.MIN_VALUE);
    const unit = text(raw.quantity_input.unit, 40);
    const roundedQuantity = raw.quantity_input.rounded_quantity === undefined
      ? undefined : finiteNumber(raw.quantity_input.rounded_quantity, Number.MIN_VALUE) ?? undefined;
    const boardCount = raw.quantity_input.board_count === undefined
      ? undefined : finiteNumber(raw.quantity_input.board_count, 1);
    const rawFinishes = raw.finishes === undefined ? [] : raw.finishes;
    const finishes = Array.isArray(rawFinishes) ? rawFinishes.map((item) => text(item, 80)) : null;
    const color = raw.color === undefined || raw.color === "" ? "" : text(raw.color, 120);
    if (!sku || !/^[A-Za-z0-9._:-]+$/.test(sku) || !unit || quantity === null
      || (raw.dimensions !== undefined && raw.dimensions !== null && raw.dimensions !== "" && !dimensions)
      || (raw.length_m !== undefined && raw.length_m !== null && length === null)
      || (raw.length_label !== undefined && raw.length_label !== null && raw.length_label !== "" && !lengthLabel)
      || (raw.grade !== undefined && raw.grade !== null && raw.grade !== "" && !grade)
      || (mode !== "base_unit" && mode !== "manager_verification")
      || (raw.quantity_input.rounded_quantity !== undefined && roundedQuantity === undefined)
      || (raw.quantity_input.board_count !== undefined && (!boardCount || !Number.isInteger(boardCount)))
      || !finishes || finishes.length > 12 || finishes.some((item) => !item) || color === null) {
      throw new PublicSiteApiError("invalid_request", 400);
    }
    return {
      sku,
      dimensions,
      length_m: length,
      length_label: lengthLabel,
      grade,
      quantity_input: {
        mode,
        quantity,
        unit,
        ...(roundedQuantity === undefined ? {} : { rounded_quantity: roundedQuantity }),
        ...(boardCount === undefined ? {} : { board_count: boardCount }),
      },
      finishes: finishes as string[],
      color,
    };
  });

  return {
    contact: { name, phone, ...(email ? { email } : {}) },
    consent: { accepted: true, version: consentVersion },
    items,
  };
}

function parseReceipt(value: unknown): PublicSiteIntakeReceipt {
  if (!isRecord(value) || value.schema_version !== "public-site-intake-v1"
    || !["created", "existing", "manager_review"].includes(String(value.status))
    || !["created", "existing"].includes(String(value.crm_deal))) {
    throw new PublicSiteApiError("invalid_upstream_response", 502);
  }
  return {
    schema_version: "public-site-intake-v1",
    status: value.status as PublicSiteIntakeReceipt["status"],
    crm_deal: value.crm_deal as PublicSiteIntakeReceipt["crm_deal"],
  };
}

export async function submitPublicSiteIntake(value: unknown, idempotencyKey: string | null): Promise<PublicSiteIntakeReceipt> {
  const config = getConfig(true);
  if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)) {
    throw new PublicSiteApiError("idempotency_key_required", 400);
  }
  const payload = normalizeIntake(value, config.consentVersion!);
  const result = await upstreamJson(endpoint(config, "intake"), {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
    body: JSON.stringify(payload),
  });
  return parseReceipt(result);
}

export function assertSiteOrigin(request: Request): void {
  const expected = process.env.LIST_SITE_ORIGIN;
  const received = request.headers.get("origin");
  if (!expected || !received) throw new PublicSiteApiError("origin_not_allowed", 403);
  try {
    if (new URL(expected).origin !== new URL(received).origin) throw new PublicSiteApiError("origin_not_allowed", 403);
  } catch (error) {
    if (error instanceof PublicSiteApiError) throw error;
    throw new PublicSiteApiError("origin_not_allowed", 403);
  }
}

export function publicSiteError(error: unknown): { status: number; code: string } {
  if (error instanceof PublicSiteApiError) return { status: error.status, code: error.code };
  return { status: 503, code: "public_site_api_unavailable" };
}
