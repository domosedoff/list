/** Server-only adapter for the reviewed retail-price and private stock-validation contract. */

export const PLATFORM_CONTRACT_VERSION = "site-publication-sale-tiers-zero-stock-20261128-r3-owner-rounding";
export const PLATFORM_RELEASE_MANIFEST_SHA256 = "cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08";
export const PLATFORM_API_CONTRACT_SHA256 = "d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e";
export const PLATFORM_MAPPING_CONTRACT_SHA256 = "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7";
export const PLATFORM_CONTRACT_ACK = `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`;
export const MAX_STOCK_VALIDATION_LINES = 100;
export const MAX_STOCK_VALIDATION_BODY_BYTES = 64 * 1024;

const MAX_CATALOG_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_VALIDATION_RESPONSE_BYTES = 64 * 1024;
const CATALOG_FRESHNESS_LIMIT_MS = 300_000;
const VALIDATION_FRESHNESS_LIMIT_MS = 5_000;
const MAX_FUTURE_CLOCK_SKEW_MS = 2_000;
const SITE_RATE_WINDOW_MS = 60_000;
const SITE_RATE_LIMIT = 25;
const PLATFORM_API_ORIGIN = "https://kb.complexmedia.ru";

export type PublicSiteDimension = { key: string; value: string; unit: string };
export type PublicSiteRetailPrice = {
  amount_kopecks: number;
  currency: "RUB";
  basis_unit: string;
  updated_at: string;
};
export type PublicSiteCatalogItem = {
  sku: string;
  name: string;
  dimensions: PublicSiteDimension[];
  price: PublicSiteRetailPrice;
};
export type PublicSiteCatalog = {
  freshness: "fresh" | "stale";
  as_of: string | null;
  valid_until: string | null;
  items: PublicSiteCatalogItem[];
};
export type StockValidationLine = {
  sku: string;
  dimensions: PublicSiteDimension[];
  quantity: string;
  unit: string;
};

export class PublicSiteApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status = 503) {
    super(code);
    this.name = "PublicSiteApiError";
    this.code = code;
    this.status = status;
  }
}

type SitePublicationConfig = {
  baseUrl: URL;
  publicId: string;
  origin: string;
};

type ApiConfig = SitePublicationConfig & {
  maxFeedAgeSeconds: number | null;
  stockToken: string | null;
};

type ValidationDependencies = {
  fetcher?: typeof fetch;
  now?: () => number;
  allowRequest?: () => boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, required: string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === required.length && required.every((key) => Object.hasOwn(value, key));
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= max && !/[\u0000-\u001f\u007f]/u.test(normalized)
    ? normalized : null;
}

function isoTime(value: unknown): { text: string; ms: number } | null {
  const normalized = text(value, 40);
  if (!normalized || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(normalized)) return null;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) && new Date(ms).toISOString() === normalized ? { text: normalized, ms } : null;
}

function decimal(value: unknown, max = 32, allowZero = false): string | null {
  if (typeof value !== "string" || value.length > max || !/^\d+(?:\.\d{1,9})?$/u.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const atoms = BigInt(whole) * BigInt(1_000_000_000) + BigInt((fraction + "0".repeat(9)).slice(0, 9));
  return (allowZero ? atoms >= BigInt(0) : atoms > BigInt(0)) && atoms <= BigInt(Number.MAX_SAFE_INTEGER) ? value : null;
}

function normalizeDimensions(value: unknown): PublicSiteDimension[] | null {
  if (!Array.isArray(value) || value.length > 12) return null;
  const seen = new Set<string>();
  const dimensions: PublicSiteDimension[] = [];
  for (const item of value) {
    if (!isRecord(item) || !onlyKeys(item, ["key", "value", "unit"])) return null;
    const key = text(item.key, 64)?.toLowerCase();
    const valueText = typeof item.value === "number" && Number.isFinite(item.value) ? String(item.value) : text(item.value, 40);
    const unit = text(item.unit, 32);
    if (!key || !/^[\p{L}][\p{L}\p{N}_-]*$/u.test(key) || seen.has(key)
      || !valueText || !decimal(valueText, 40, true) || !unit) return null;
    seen.add(key);
    dimensions.push({ key, value: valueText, unit });
  }
  return dimensions.sort((left, right) => left.key.localeCompare(right.key));
}

function apiConfig(resource: "catalog" | "validation"): ApiConfig {
  const enabled = resource === "catalog"
    ? process.env.LIST_SITE_RETAIL_FEED_ENABLED === "true"
    : process.env.LIST_SITE_STOCK_VALIDATION_ENABLED === "true";
  if (!enabled || process.env.LIST_SITE_API_CONTRACT_VERSION !== PLATFORM_CONTRACT_ACK) {
    throw new PublicSiteApiError("integration_disabled");
  }

  const maxFeedAgeSeconds = resource === "catalog"
    ? (/^\d{1,3}$/u.test(process.env.LIST_SITE_MAX_FEED_AGE_SECONDS ?? "")
      ? Number(process.env.LIST_SITE_MAX_FEED_AGE_SECONDS) : 0)
    : null;
  const stockToken = resource === "validation" ? process.env.LIST_SITE_STOCK_VALIDATION_TOKEN ?? "" : null;
  const validStockToken = stockToken !== null && /^[A-Za-z0-9_-]{43}$/u.test(stockToken)
    && Buffer.from(stockToken, "base64url").length === 32
    && Buffer.from(stockToken, "base64url").toString("base64url") === stockToken;
  if ((resource === "catalog" && (maxFeedAgeSeconds === null || maxFeedAgeSeconds < 1 || maxFeedAgeSeconds > 300))
    || (resource === "validation" && !validStockToken)) {
    throw new PublicSiteApiError("integration_not_configured");
  }
  return { ...getSitePublicationConfig(), maxFeedAgeSeconds, stockToken };
}

/** Configuration readiness only; this never calls the platform or exposes a token. */
export function siteStockValidationConfigured(): boolean {
  try { apiConfig("validation"); return true; } catch { return false; }
}

export function getSitePublicationConfig(): SitePublicationConfig {
  const rawBase = process.env.LIST_SITE_API_BASE_URL;
  const publicId = text(process.env.LIST_SITE_PUBLIC_ID, 32);
  const rawOrigin = process.env.LIST_SITE_ORIGIN;
  if (!rawBase || !publicId || !/^[A-Za-z0-9_-]{32}$/u.test(publicId) || !rawOrigin) {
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
  if (baseUrl.origin !== PLATFORM_API_ORIGIN || baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password || baseUrl.pathname !== "/"
    || baseUrl.search || baseUrl.hash || siteOrigin.protocol !== "https:" || siteOrigin.username || siteOrigin.password
    || siteOrigin.pathname !== "/" || siteOrigin.search || siteOrigin.hash || rawOrigin !== siteOrigin.origin) {
    throw new PublicSiteApiError("integration_not_configured");
  }
  return { baseUrl, publicId, origin: siteOrigin.origin };
}

function endpoint(config: ApiConfig, resource: "catalog" | "wholesale" | "stock-validation" | "retail-discounts"): URL {
  return new URL(`/api/public/site/${encodeURIComponent(config.publicId)}/${resource}`, config.baseUrl);
}

async function readJsonLimited(response: Response, limit: number): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new PublicSiteApiError("invalid_upstream_response", 503);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new PublicSiteApiError("invalid_upstream_response", 503);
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
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new PublicSiteApiError("invalid_upstream_response", 503);
  }
}

export function parsePublicRetailCatalog(value: unknown, maxAgeSeconds: number, now: number): PublicSiteCatalog {
  if (!isRecord(value) || !onlyKeys(value, ["ok", "as_of", "valid_until", "items"]) || value.ok !== true
    || !Array.isArray(value.items) || value.items.length > 1000) {
    throw new PublicSiteApiError("invalid_upstream_response", 503);
  }
  const asOf = isoTime(value.as_of);
  const validUntil = isoTime(value.valid_until);
  if (!asOf || !validUntil || asOf.ms > now + MAX_FUTURE_CLOCK_SKEW_MS || validUntil.ms <= asOf.ms
    || validUntil.ms - asOf.ms > CATALOG_FRESHNESS_LIMIT_MS) {
    throw new PublicSiteApiError("invalid_upstream_response", 503);
  }
  if (validUntil.ms <= now || now - asOf.ms > maxAgeSeconds * 1000) {
    return { freshness: "stale", as_of: asOf.text, valid_until: validUntil.text, items: [] };
  }

  const items: PublicSiteCatalogItem[] = [];
  const identities = new Set<string>();
  for (const raw of value.items) {
    if (!isRecord(raw) || !onlyKeys(raw, ["sku", "name", "dimensions", "price"]) || !isRecord(raw.price)
      || !onlyKeys(raw.price, ["amount_kopecks", "currency", "basis_unit", "updated_at"])) {
      throw new PublicSiteApiError("invalid_upstream_response", 503);
    }
    const sku = text(raw.sku, 120);
    const name = text(raw.name, 240);
    const dimensions = normalizeDimensions(raw.dimensions);
    const price = raw.price;
    const basisUnit = text(price.basis_unit, 32);
    const updatedAt = isoTime(price.updated_at);
    if (!sku || !/^[\p{L}\p{N}][\p{L}\p{N}._:/-]{0,119}$/u.test(sku) || !name || !dimensions
      || !Number.isSafeInteger(price.amount_kopecks) || (price.amount_kopecks as number) <= 0
      || price.currency !== "RUB" || !basisUnit || !updatedAt || updatedAt.ms > asOf.ms + MAX_FUTURE_CLOCK_SKEW_MS) {
      throw new PublicSiteApiError("invalid_upstream_response", 503);
    }
    const identity = JSON.stringify([sku, dimensions]);
    if (identities.has(identity)) throw new PublicSiteApiError("invalid_upstream_response", 503);
    identities.add(identity);
    items.push({
      sku,
      name,
      dimensions,
      price: { amount_kopecks: price.amount_kopecks as number, currency: "RUB", basis_unit: basisUnit, updated_at: updatedAt.text },
    });
  }
  return { freshness: "fresh", as_of: asOf.text, valid_until: validUntil.text, items };
}

async function platformJson(url: URL, init: RequestInit, limit: number, fetcher: typeof fetch = fetch): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetcher(url, {
      ...init,
      cache: "no-store",
      credentials: "omit",
      redirect: "manual",
      signal: controller.signal,
    });
    if (response.status !== 200 || !response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      throw new PublicSiteApiError("upstream_unavailable", 503);
    }
    return await readJsonLimited(response, limit);
  } catch (error) {
    if (error instanceof PublicSiteApiError) throw error;
    throw new PublicSiteApiError("upstream_unavailable", 503);
  } finally {
    clearTimeout(timeout);
  }
}

// Share only an active catalog request. Never reuse an already served snapshot.
let catalogInFlight: Promise<unknown> | null = null;

export async function getPublicSiteCatalog(now?: number): Promise<PublicSiteCatalog> {
  const config = apiConfig("catalog");
  if (!catalogInFlight) {
    const query = platformJson(endpoint(config, "catalog"), {
      method: "GET",
      headers: { accept: "application/json", origin: config.origin },
    }, MAX_CATALOG_RESPONSE_BYTES);
    catalogInFlight = query;
    const clear = () => { if (catalogInFlight === query) catalogInFlight = null; };
    void query.then(clear, clear);
  }
  const payload = await catalogInFlight;
  // The platform takes its timestamp when it handles our request, not when we start it.
  return parsePublicRetailCatalog(payload, config.maxFeedAgeSeconds!, now ?? Date.now());
}

export type RetailDiscountRule = { minimum: number; rate: number };

export async function getPublicRetailDiscounts(): Promise<RetailDiscountRule[]> {
  const config = apiConfig("catalog");
  const payload = await platformJson(endpoint(config, "retail-discounts"), {
    method: "GET",
    headers: { accept: "application/json", origin: config.origin },
  }, 8 * 1024);
  if (!isRecord(payload) || !onlyKeys(payload, ["rules"]) || !Array.isArray(payload.rules) || payload.rules.length > 20) {
    throw new PublicSiteApiError("invalid_upstream_response", 503);
  }
  let previous = 0;
  return payload.rules.map(rule => {
    if (!isRecord(rule) || !onlyKeys(rule, ["minimum", "rate"])
      || typeof rule.minimum !== "number" || !Number.isSafeInteger(rule.minimum) || rule.minimum <= previous
      || typeof rule.rate !== "number" || !Number.isInteger(rule.rate) || rule.rate <= 0 || rule.rate > 10_000) {
      throw new PublicSiteApiError("invalid_upstream_response", 503);
    }
    previous = rule.minimum;
    return { minimum: rule.minimum, rate: rule.rate };
  });
}

export async function getPublicWholesaleCatalog(): Promise<PublicSiteCatalog> {
  const config = apiConfig("catalog");
  const payload = await platformJson(endpoint(config, "wholesale"), {
    method: "GET",
    headers: { accept: "application/json", origin: config.origin },
  }, MAX_CATALOG_RESPONSE_BYTES);
  return parsePublicRetailCatalog(payload, config.maxFeedAgeSeconds!, Date.now());
}

export function requestJson(body: unknown, status: number, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Pragma": "no-cache",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

function requestFailure(status: number, error: "request_rejected" | "request_too_large" | "line_limit_exceeded" | "validation_unavailable") {
  return requestJson(error === "line_limit_exceeded" ? { error, max_lines: MAX_STOCK_VALIDATION_LINES } : { error }, status);
}

export function assertSameOrigin(request: Request, expectedOrigin: string): boolean {
  const received = request.headers.get("origin");
  if (received !== expectedOrigin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  return true;
}

export async function readRequestBody(request: Request, limit = MAX_STOCK_VALIDATION_BODY_BYTES): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && /^\d+$/u.test(contentLength) && Number(contentLength) > limit) {
    throw new PublicSiteApiError("request_too_large", 413);
  }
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
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new PublicSiteApiError("invalid_request", 400);
  }
}

export function parseStockValidationLines(value: unknown): StockValidationLine[] {
  if (!isRecord(value) || !onlyKeys(value, ["lines"]) || !Array.isArray(value.lines) || value.lines.length === 0) {
    throw new PublicSiteApiError("invalid_request", 400);
  }
  if (value.lines.length > MAX_STOCK_VALIDATION_LINES) throw new PublicSiteApiError("line_limit_exceeded", 413);
  return value.lines.map((raw) => {
    if (!isRecord(raw) || !onlyKeys(raw, ["sku", "dimensions", "quantity", "unit"])) {
      throw new PublicSiteApiError("invalid_request", 400);
    }
    const sku = text(raw.sku, 120);
    const dimensions = normalizeDimensions(raw.dimensions);
    const quantity = decimal(raw.quantity, 32);
    const unit = text(raw.unit, 32);
    if (!sku || !/^[\p{L}\p{N}][\p{L}\p{N}._:/-]{0,119}$/u.test(sku) || !dimensions || !quantity
      || !unit || !/^[\p{L}\p{N}²°%./ _-]{1,32}$/u.test(unit)) {
      throw new PublicSiteApiError("invalid_request", 400);
    }
    return { sku, dimensions, quantity, unit };
  });
}

function validValidationResponse(value: unknown, lineCount: number, now: number): boolean {
  if (!isRecord(value) || !onlyKeys(value, ["ok", "checked_at", "valid_until", "results"]) || value.ok !== true
    || !Array.isArray(value.results) || value.results.length !== lineCount) return false;
  const checkedAt = isoTime(value.checked_at);
  const validUntil = isoTime(value.valid_until);
  if (!checkedAt || !validUntil || checkedAt.ms > now + MAX_FUTURE_CLOCK_SKEW_MS || validUntil.ms <= now
    || validUntil.ms <= checkedAt.ms || validUntil.ms - checkedAt.ms > VALIDATION_FRESHNESS_LIMIT_MS) return false;
  const seen = new Set<number>();
  for (const result of value.results) {
    if (!isRecord(result) || !onlyKeys(result, ["line_index", "status"])
      || !Number.isSafeInteger(result.line_index) || (result.line_index as number) < 0
      || (result.line_index as number) >= lineCount || seen.has(result.line_index as number)
      || !["fulfillable", "manager_confirmation_required", "verification_required"].includes(String(result.status))) return false;
    seen.add(result.line_index as number);
  }
  return seen.size === lineCount;
}

let rateWindowStartedAt = 0;
let requestsInRateWindow = 0;

function allowSiteValidationRequest(now: number): boolean {
  if (now - rateWindowStartedAt >= SITE_RATE_WINDOW_MS || now < rateWindowStartedAt) {
    rateWindowStartedAt = now;
    requestsInRateWindow = 0;
  }
  requestsInRateWindow += 1;
  return requestsInRateWindow <= SITE_RATE_LIMIT;
}

/** Native Request/Response handler so the BFF boundary can be tested without Next or a live network. */
export async function handleSiteStockValidation(request: Request, dependencies: ValidationDependencies = {}): Promise<Response> {
  if (request.method !== "POST") return requestFailure(405, "request_rejected");
  if (request.headers.has("authorization") || request.headers.has("x-platform-url")) {
    return requestFailure(400, "request_rejected");
  }

  let config: ApiConfig;
  try {
    config = apiConfig("validation");
  } catch {
    return requestFailure(503, "validation_unavailable");
  }
  if (!assertSameOrigin(request, config.origin)) return requestFailure(403, "request_rejected");
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return requestFailure(415, "request_rejected");
  }

  const now = (dependencies.now ?? Date.now)();
  const allowRequest = dependencies.allowRequest ?? (() => allowSiteValidationRequest(now));
  if (!allowRequest()) return requestFailure(503, "validation_unavailable");

  let lines: StockValidationLine[];
  try {
    lines = parseStockValidationLines(await readRequestBody(request));
  } catch (error) {
    if (error instanceof PublicSiteApiError && error.code === "line_limit_exceeded") {
      return requestFailure(error.status, "line_limit_exceeded");
    }
    if (error instanceof PublicSiteApiError && error.code === "request_too_large") {
      return requestFailure(error.status, "request_too_large");
    }
    return requestFailure(400, "request_rejected");
  }

  try {
    await checkStock(config, lines, dependencies.fetcher, dependencies.now);
    return requestJson({ ok: true, next_step: "manager_confirmation" }, 200);
  } catch {
    return requestFailure(503, "validation_unavailable");
  }
}

// Server-only: the public cart handler still redacts per-SKU responses.
async function checkStock(config: ApiConfig, lines: StockValidationLine[], fetcher = fetch, now = Date.now) {
    const upstream = await platformJson(endpoint(config, "stock-validation"), {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        origin: config.origin,
        authorization: `Bearer ${config.stockToken}`,
      },
      body: JSON.stringify({ lines }),
    }, MAX_VALIDATION_RESPONSE_BYTES, fetcher);
    if (!validValidationResponse(upstream, lines.length, now())) {
      throw new PublicSiteApiError("validation_unavailable");
    }
    return upstream as { ok: true; checked_at: string; valid_until: string; results: { line_index: number; status: string }[] };
}

export async function checkFeedStock(lines: StockValidationLine[]) {
  const checked = await checkStock(apiConfig("validation"), parseStockValidationLines({ lines }));
  return {
    ok: true, checked_at: checked.checked_at, valid_until: checked.valid_until,
    statusBySku: Object.fromEntries(checked.results.map(r => [lines[r.line_index].sku, r.status])),
  };
}
