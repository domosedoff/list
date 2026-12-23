import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import {
  MAX_STOCK_VALIDATION_BODY_BYTES,
  MAX_STOCK_VALIDATION_LINES,
  PLATFORM_API_CONTRACT_SHA256,
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MAPPING_CONTRACT_SHA256,
  PLATFORM_RELEASE_MANIFEST_SHA256,
  PublicSiteApiError,
  handleSiteStockValidation,
  parsePublicRetailCatalog,
  parseStockValidationLines,
} from "../../lib/site-public-api.ts";
import {
  buildStockValidationRequest,
  findPublishedVariant,
  formatRetailPrice,
  parseStockValidationBrowserResponse,
  requestStockValidation,
} from "../../lib/site-checkout.ts";
import { expireSnapshotState, scheduleSnapshotExpiry, visibleSnapshotItems } from "../../lib/site-freshness.ts";
import { readCart, saveCart } from "../../app/catalog/cart-storage.ts";
import { GET as getCatalog } from "../../app/api/site/catalog/route.ts";
import { POST as postStockValidation } from "../../app/api/site/stock-validation/route.ts";
import { POST as postIntake } from "../../app/api/site/intake/route.ts";
import { POST as getReceipt } from "../../app/api/site/intake/receipt/route.ts";

const NOW = Date.now();
const ORIGIN = "https://list.example.test";
const PUBLIC_ID = "P".repeat(32);
const TOKEN = "A".repeat(43);
const ACK = `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`;
const ENV_KEYS = [
  "LIST_SITE_RETAIL_FEED_ENABLED",
  "LIST_SITE_STOCK_VALIDATION_ENABLED",
  "LIST_SITE_API_CONTRACT_VERSION",
  "LIST_SITE_API_BASE_URL",
  "LIST_SITE_PUBLIC_ID",
  "LIST_SITE_ORIGIN",
  "LIST_SITE_MAX_FEED_AGE_SECONDS",
  "LIST_SITE_STOCK_VALIDATION_TOKEN",
  "LIST_SITE_SYNTHETIC_FIXTURE",
  "NODE_ENV",
];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;

function configure({ feed = false, validation = true, token = TOKEN } = {}) {
  process.env.LIST_SITE_RETAIL_FEED_ENABLED = String(feed);
  process.env.LIST_SITE_STOCK_VALIDATION_ENABLED = String(validation);
  process.env.LIST_SITE_API_CONTRACT_VERSION = ACK;
  process.env.LIST_SITE_API_BASE_URL = "https://kb.complexmedia.ru";
  process.env.LIST_SITE_PUBLIC_ID = PUBLIC_ID;
  process.env.LIST_SITE_ORIGIN = ORIGIN;
  process.env.LIST_SITE_MAX_FEED_AGE_SECONDS = "60";
  if (token === null) delete process.env.LIST_SITE_STOCK_VALIDATION_TOKEN;
  else process.env.LIST_SITE_STOCK_VALIDATION_TOKEN = token;
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  globalThis.fetch = originalFetch;
  saveCart([]);
});

function retailCatalog({ asOf = NOW - 1000, validUntil = NOW + 4000, item = undefined, extra = {} } = {}) {
  return {
    ok: true,
    as_of: new Date(asOf).toISOString(),
    valid_until: new Date(validUntil).toISOString(),
    items: [item ?? {
      sku: "SYNTH-WOOD-001",
      name: "Synthetic timber",
      dimensions: [
        { key: "length", value: "3", unit: "m" },
        { key: "thickness", value: "50", unit: "mm" },
        { key: "width", value: "50", unit: "mm" },
      ],
      price: { amount_kopecks: 123450, currency: "RUB", basis_unit: "м²", updated_at: new Date(asOf).toISOString() },
    }],
    ...extra,
  };
}

function stockLine(overrides = {}) {
  return {
    sku: "SYNTH-WOOD-001",
    dimensions: [
      { key: "length", value: "3", unit: "m" },
      { key: "thickness", value: "50", unit: "mm" },
      { key: "width", value: "50", unit: "mm" },
    ],
    quantity: "0.59",
    unit: "м²",
    ...overrides,
  };
}

function cartLine(overrides = {}) {
  return {
    id: "line-1", sku: "SYNTH-WOOD-001", title: "Synthetic timber", dimensions: "50 × 50 мм", length: "3 м",
    lengthM: 3, grade: "B", quantity: 0.59, unit: "м²", boards: 1, roundedQuantity: 0.6, finishes: [], color: "", ...overrides,
  };
}

const product = { sku: "SYNTH-WOOD-001", kind: "timber", dimensions: "50 × 50 мм", lengthM: 3, unit: null };
const products = new Map([[product.sku, product]]);

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

function validatorBody(statuses, { checkedAt = NOW, validUntil = NOW + 5000, extra = {} } = {}) {
  return {
    ok: true,
    checked_at: new Date(checkedAt).toISOString(),
    valid_until: new Date(validUntil).toISOString(),
    results: statuses.map((status, line_index) => ({ line_index, status })),
    ...extra,
  };
}

function siteRequest(lines = [stockLine()], { bodyText = undefined, headers = {} } = {}) {
  const body = bodyText ?? JSON.stringify({ lines });
  return new Request(`${ORIGIN}/api/site/stock-validation`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "sec-fetch-site": "same-origin",
      "content-type": "application/json",
      ...headers,
    },
    body,
  });
}

function noForbiddenStockKeys(value) {
  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      pending.push(...current);
      continue;
    }
    if (!current || typeof current !== "object") continue;
    for (const [key, child] of Object.entries(current)) {
      assert.equal(/^(?:quantity|available|availability|stock|warehouse_id|erp_item_id|wholesale|supplier_cost|generic_price|legacy_price)$/iu.test(key), false, `forbidden field ${key}`);
      pending.push(child);
    }
  }
}

test("public retail catalog accepts only explicit retail DTO and strips it to the exact browser allowlist", async () => {
  configure({ feed: true, validation: false });
  const normalized = parsePublicRetailCatalog(retailCatalog(), 60, NOW);
  assert.equal(normalized.freshness, "fresh");
  assert.equal(normalized.items[0].price.amount_kopecks, 123450);
  assert.equal(formatRetailPrice(normalized.items[0]), "1 234,50 ₽ / м²");
  assert.deepEqual(Object.keys(normalized.items[0]).sort(), ["dimensions", "name", "price", "sku"]);
  assert.deepEqual(Object.keys(normalized.items[0].price).sort(), ["amount_kopecks", "basis_unit", "currency", "updated_at"]);
  noForbiddenStockKeys(normalized);

  for (const forbidden of [
    { quantity: { available: "8", unit: "шт" } },
    { available: "8" },
    { availability: "fulfillable" },
    { wholesale_price: 123 },
    { supplier_cost: 123 },
  ]) {
    assert.throws(() => parsePublicRetailCatalog(retailCatalog({ item: { ...retailCatalog().items[0], ...forbidden } }), 60, NOW), PublicSiteApiError);
  }
  assert.throws(() => parsePublicRetailCatalog(retailCatalog({ extra: { stock: "hidden" } }), 60, NOW), PublicSiteApiError);
  const invalidDate = retailCatalog().items[0];
  assert.throws(() => parsePublicRetailCatalog({
    ...retailCatalog(),
    items: [{ ...invalidDate, price: { ...invalidDate.price, updated_at: "2026-02-30T10:00:00.000Z" } }],
  }, 60, NOW), PublicSiteApiError);
  assert.throws(() => parsePublicRetailCatalog({
    ...retailCatalog(),
    items: [{ ...invalidDate, price: { ...invalidDate.price, updated_at: new Date(NOW + 3000).toISOString() } }],
  }, 60, NOW), PublicSiteApiError);
  assert.throws(() => parsePublicRetailCatalog(retailCatalog({ asOf: NOW + 3000, validUntil: NOW + 7000 }), 60, NOW), PublicSiteApiError);
});

test("expired or over-age retail snapshot returns an empty stale catalog; expiry clears rendered prices", () => {
  const expired = parsePublicRetailCatalog(retailCatalog({ validUntil: NOW - 1 }), 60, NOW);
  assert.deepEqual(expired, { freshness: "stale", as_of: new Date(NOW - 1000).toISOString(), valid_until: new Date(NOW - 1).toISOString(), items: [] });
  const old = parsePublicRetailCatalog(retailCatalog({ asOf: NOW - 61_000, validUntil: NOW + 1000 }), 60, NOW);
  assert.equal(old.freshness, "stale");
  assert.deepEqual(old.items, []);

  let now = 10;
  let callback;
  let feed = { status: "fresh", mode: "live", catalog: { items: [{ sku: "P", price: { amount_kopecks: 1 } }] } };
  const cancel = scheduleSnapshotExpiry(20, () => now, (fn) => { callback = fn; return 1; }, () => {}, () => {
    feed = expireSnapshotState(feed, 20, now, "live");
  });
  assert.equal(visibleSnapshotItems(feed.status, feed.catalog)?.length, 1);
  now = 20;
  callback();
  assert.equal(feed.status, "stale");
  assert.equal(visibleSnapshotItems(feed.status, feed.catalog), undefined);
  cancel();
});

test("catalog BFF returns only price DTO and generic stale/error responses", async () => {
  configure({ feed: true, validation: false });
  globalThis.fetch = async () => jsonResponse(retailCatalog());
  const freshResponse = await getCatalog();
  const fresh = await freshResponse.json();
  assert.equal(freshResponse.status, 200);
  assert.deepEqual(Object.keys(fresh).sort(), ["catalog", "mode", "products"]);
  assert.equal(fresh.mode, "live");
  assert.deepEqual(fresh.products, [], "a platform SKU absent from the local display catalog is not exposed as a static row");
  noForbiddenStockKeys(fresh);
  assert.equal(JSON.stringify(fresh).includes(TOKEN), false);

  globalThis.fetch = async () => jsonResponse(retailCatalog({ validUntil: NOW - 1 }));
  const stale = await (await getCatalog()).json();
  assert.equal(stale.catalog.freshness, "stale");
  assert.deepEqual(stale.catalog.items, []);
  assert.deepEqual(stale.products, []);
  noForbiddenStockKeys(stale);

  globalThis.fetch = async () => jsonResponse({ ok: true, quantity: { available: "9" } });
  const failedResponse = await getCatalog();
  assert.equal(failedResponse.status, 503);
  assert.deepEqual(await failedResponse.json(), { error: "catalog_unavailable" });
});

test("price lookup requires an exact SKU and full dimension tuple", () => {
  const items = parsePublicRetailCatalog(retailCatalog(), 60, NOW).items;
  assert.equal(findPublishedVariant(items, product)?.sku, product.sku);
  assert.equal(findPublishedVariant(items, { ...product, dimensions: "40 × 50 мм" }), null);
  const ambiguous = [...items, { ...items[0], price: { ...items[0].price, amount_kopecks: 234500 } }];
  assert.equal(findPublishedVariant(ambiguous, product), null);
});

test("stock line builder sends exact variant and preserves duplicate cart lines without merging", () => {
  const publicItems = parsePublicRetailCatalog(retailCatalog(), 60, NOW).items;
  const repeated = [cartLine({ quantity: 0.1 }), cartLine({ id: "line-2", quantity: 0.2 })];
  const built = buildStockValidationRequest(repeated, products, publicItems);
  assert.equal(built.blocked, false);
  assert.equal(built.lines.length, 2);
  assert.equal(built.lines[0].quantity, "0.1");
  assert.equal(built.lines[1].quantity, "0.2");
  assert.deepEqual(built.lines[0].dimensions, stockLine().dimensions);
  assert.equal(built.lines[0].unit, "м²");

  const noRetailRow = buildStockValidationRequest(repeated, products, []);
  assert.deepEqual(noRetailRow, { lines: [], blocked: true, error: "invalid_cart" }, "a line without a fresh exact price row is not publicly purchasable");
});

test("stock line builder accepts 100, rejects 101 atomically, and does not truncate invalid carts", () => {
  const line = cartLine();
  const publicItems = parsePublicRetailCatalog(retailCatalog(), 60, NOW).items;
  const max = buildStockValidationRequest(Array.from({ length: MAX_STOCK_VALIDATION_LINES }, (_, i) => ({ ...line, id: `line-${i}` })), products, publicItems);
  assert.equal(max.blocked, false);
  assert.equal(max.lines.length, 100);
  const over = buildStockValidationRequest(Array.from({ length: MAX_STOCK_VALIDATION_LINES + 1 }, (_, i) => ({ ...line, id: `line-${i}` })), products, publicItems);
  assert.deepEqual(over, { lines: [], blocked: true, error: "line_limit_exceeded" });
  const invalid = buildStockValidationRequest([line, { ...line, id: "bad", sku: "UNMAPPED" }], products, publicItems);
  assert.deepEqual(invalid, { lines: [], blocked: true, error: "invalid_cart" });
});

test("cart lines stay within the tab and are copied defensively", () => {
  const line = cartLine();
  saveCart([line]);
  const loaded = readCart();
  assert.deepEqual(loaded, [line]);
  loaded[0].finishes.push("mutated copy");
  assert.deepEqual(readCart(), [line]);
  const storage = readFileSync(new URL("../../app/catalog/cart-storage.ts", import.meta.url), "utf8");
  assert.equal(storage.includes("sessionStorage.getItem"), true);
  assert.equal(storage.includes("sessionStorage.setItem"), true);
  assert.equal(storage.includes("localStorage"), false);
  assert.match(storage, /sessionStorage\.removeItem\(STORAGE_KEY\)/u);
});

test("browser BFF response is byte-shape identical for every accepted platform status", async () => {
  configure();
  const browserBodies = [];
  for (const status of ["fulfillable", "manager_confirmation_required", "verification_required"]) {
    const request = siteRequest();
    const response = await handleSiteStockValidation(request, {
      now: () => NOW,
      allowRequest: () => true,
      fetcher: async (url, init) => {
        assert.equal(String(url), `https://kb.complexmedia.ru/api/public/site/${PUBLIC_ID}/stock-validation`);
        assert.equal(init.method, "POST");
        assert.equal(new Headers(init.headers).get("authorization"), `Bearer ${TOKEN}`);
        assert.equal(new Headers(init.headers).get("origin"), ORIGIN);
        assert.equal(new Headers(init.headers).get("content-type"), "application/json");
        assert.equal(init.redirect, "manual");
        assert.equal(init.credentials, "omit");
        const posted = JSON.parse(String(init.body));
        assert.deepEqual(posted, { lines: [stockLine()] });
        return jsonResponse(validatorBody([status]));
      },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.has("access-control-allow-origin"), false);
    const body = await response.json();
    assert.deepEqual(body, { ok: true, next_step: "manager_confirmation" });
    noForbiddenStockKeys(body);
    assert.equal(JSON.stringify(body).includes(TOKEN), false);
    assert.equal(JSON.stringify(body).includes(status), false);
    browserBodies.push(JSON.stringify(body));
  }
  assert.equal(new Set(browserBodies).size, 1);
});

test("stock-validation route delegates through the same-origin BFF and returns no upstream status", async () => {
  configure();
  globalThis.fetch = async () => jsonResponse(validatorBody(["verification_required"]));
  const response = await postStockValidation(siteRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, next_step: "manager_confirmation" });
});

test("validator timeout, stale, malformed or unexpected status is generic and never echoes upstream detail", async () => {
  configure();
  const hostile = `Bearer ${TOKEN} warehouse_id available 812 fulfillable`;
  const upstreamCases = [
    async () => { throw new Error(hostile); },
    async () => jsonResponse(validatorBody(["fulfillable"], { validUntil: NOW - 1 })),
    async () => jsonResponse(validatorBody(["fulfillable"], { checkedAt: NOW + 3000, validUntil: NOW + 8000 })),
    async () => jsonResponse(validatorBody(["unavailable_or_stale"])),
    async () => jsonResponse(validatorBody(["fulfillable"], { extra: { quantity: "12" } })),
    async () => new Response("not-json", { status: 200, headers: { "content-type": "application/json" } }),
    async () => jsonResponse(validatorBody(["manager_confirmation_required"]), 503),
  ];
  for (const fetcher of upstreamCases) {
    const response = await handleSiteStockValidation(siteRequest(), { now: () => NOW, allowRequest: () => true, fetcher });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.deepEqual(body, { error: "validation_unavailable" });
    assert.equal(JSON.stringify(body).includes(TOKEN), false);
    for (const status of ["fulfillable", "manager_confirmation_required", "verification_required", "unavailable_or_stale"]) {
      assert.equal(JSON.stringify(body).includes(status), false);
    }
  }
});

test("missing or malformed server secret fails before reading the client body or calling the platform", async () => {
  configure({ token: null });
  let pulls = 0;
  const body = new ReadableStream({
    pull(controller) {
      pulls += 1;
      controller.enqueue(new TextEncoder().encode(JSON.stringify({ lines: [stockLine()] })));
      controller.close();
    },
  }, { highWaterMark: 0 });
  const request = {
    method: "POST",
    headers: new Headers({ origin: ORIGIN, "content-type": "application/json" }),
    body: { getReader() { pulls += 1; return body.getReader(); } },
  };
  let upstreamCalls = 0;
  const response = await handleSiteStockValidation(request, { fetcher: async () => { upstreamCalls += 1; return jsonResponse({}); } });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "validation_unavailable" });
  assert.equal(pulls, 0);
  assert.equal(upstreamCalls, 0);

  configure({ token: "too-short" });
  let invalidBodyReads = 0;
  const invalid = await handleSiteStockValidation({
    method: "POST",
    headers: new Headers({ origin: ORIGIN, "content-type": "application/json" }),
    body: { getReader() { invalidBodyReads += 1; throw new Error("body must not be read"); } },
  }, { fetcher: async () => { upstreamCalls += 1; return jsonResponse({}); } });
  assert.equal(invalid.status, 503);
  assert.equal(invalidBodyReads, 0);
  assert.equal(upstreamCalls, 0);

  configure({ token: "T".repeat(43) });
  let noncanonicalBodyReads = 0;
  const noncanonical = await handleSiteStockValidation({
    method: "POST",
    headers: new Headers({ origin: ORIGIN, "content-type": "application/json" }),
    body: { getReader() { noncanonicalBodyReads += 1; throw new Error("body must not be read"); } },
  }, { fetcher: async () => { upstreamCalls += 1; return jsonResponse({}); } });
  assert.equal(noncanonical.status, 503);
  assert.equal(noncanonicalBodyReads, 0);
  assert.equal(upstreamCalls, 0);
});

test("validator config does not depend on public-feed freshness settings", async () => {
  configure({ feed: false, validation: true });
  delete process.env.LIST_SITE_MAX_FEED_AGE_SECONDS;
  const response = await handleSiteStockValidation(siteRequest(), {
    now: () => NOW,
    allowRequest: () => true,
    fetcher: async () => jsonResponse(validatorBody(["verification_required"])),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, next_step: "manager_confirmation" });
});

test("origin, browser-supplied auth/URL, content type and rate limits fail closed", async () => {
  configure();
  let upstreamCalls = 0;
  const fetcher = async () => { upstreamCalls += 1; return jsonResponse(validatorBody(["fulfillable"])); };
  for (const request of [
    siteRequest([stockLine()], { headers: { origin: "https://attacker.example" } }),
    siteRequest([stockLine()], { headers: { "sec-fetch-site": "cross-site" } }),
    siteRequest([stockLine()], { headers: { authorization: `Bearer ${TOKEN}` } }),
    siteRequest([stockLine()], { headers: { "x-platform-url": "https://attacker.example" } }),
    siteRequest([stockLine()], { headers: { "content-type": "text/plain" } }),
    siteRequest([stockLine()], { headers: { "content-type": "application/jsonp" } }),
  ]) {
    const response = await handleSiteStockValidation(request, { fetcher, allowRequest: () => true, now: () => NOW });
    assert.notEqual(response.status, 200);
  }
  const limited = await handleSiteStockValidation(siteRequest(), { fetcher, allowRequest: () => false, now: () => NOW });
  assert.deepEqual(await limited.json(), { error: "validation_unavailable" });
  assert.equal(upstreamCalls, 0);
});

test("built-in validation limiter allows 25 requests and blocks the 26th in one window", async () => {
  configure();
  const rateNow = Date.now() + 120_000;
  let upstreamCalls = 0;
  const fetcher = async () => {
    upstreamCalls += 1;
    return jsonResponse(validatorBody(["verification_required"], { checkedAt: rateNow, validUntil: rateNow + 5000 }));
  };
  for (let index = 0; index < 25; index += 1) {
    const response = await handleSiteStockValidation(siteRequest(), { now: () => rateNow, fetcher });
    assert.equal(response.status, 200);
  }
  const limited = await handleSiteStockValidation(siteRequest(), { now: () => rateNow, fetcher });
  assert.equal(limited.status, 503);
  assert.deepEqual(await limited.json(), { error: "validation_unavailable" });
  assert.equal(upstreamCalls, 25);
});

test("line limit and 64 KiB body limit are exact, bounded and never partially forwarded", async () => {
  configure();
  let upstreamCalls = 0;
  const fetcher = async (_url, init) => {
    upstreamCalls += 1;
    const posted = JSON.parse(String(init.body));
    return jsonResponse(validatorBody(posted.lines.map(() => "verification_required")));
  };

  const tooMany = siteRequest(Array.from({ length: MAX_STOCK_VALIDATION_LINES + 1 }, () => stockLine()));
  const overLineResponse = await handleSiteStockValidation(tooMany, { fetcher, allowRequest: () => true, now: () => NOW });
  assert.equal(overLineResponse.status, 413);
  assert.deepEqual(await overLineResponse.json(), { error: "line_limit_exceeded", max_lines: 100 });
  assert.equal(upstreamCalls, 0);

  const exactLineRequest = siteRequest(Array.from({ length: MAX_STOCK_VALIDATION_LINES }, () => stockLine()));
  const exactLineResponse = await handleSiteStockValidation(exactLineRequest, { fetcher, allowRequest: () => true, now: () => NOW });
  assert.equal(exactLineResponse.status, 200);
  assert.equal(upstreamCalls, 1);

  const validBody = JSON.stringify({ lines: [stockLine()] });
  const exactBody = validBody + " ".repeat(MAX_STOCK_VALIDATION_BODY_BYTES - Buffer.byteLength(validBody));
  assert.equal(Buffer.byteLength(exactBody), MAX_STOCK_VALIDATION_BODY_BYTES);
  const exactBodyResponse = await handleSiteStockValidation(siteRequest(undefined, { bodyText: exactBody }), {
    fetcher, allowRequest: () => true, now: () => NOW,
  });
  assert.equal(exactBodyResponse.status, 200);
  assert.equal(upstreamCalls, 2);

  let pulls = 0;
  const contentLengthRequest = {
    method: "POST",
    headers: new Headers({ origin: ORIGIN, "content-type": "application/json", "content-length": String(MAX_STOCK_VALIDATION_BODY_BYTES + 1) }),
    body: { getReader() { pulls += 1; return new ReadableStream({ pull(controller) { controller.close(); } }).getReader(); } },
  };
  const contentLengthResponse = await handleSiteStockValidation(contentLengthRequest, { fetcher, allowRequest: () => true, now: () => NOW });
  assert.equal(contentLengthResponse.status, 413);
  assert.equal(pulls, 0);
  assert.equal(upstreamCalls, 2);

  const oversized = validBody + " ".repeat(MAX_STOCK_VALIDATION_BODY_BYTES + 1 - Buffer.byteLength(validBody));
  const oversizedResponse = await handleSiteStockValidation(siteRequest(undefined, { bodyText: oversized }), {
    fetcher, allowRequest: () => true, now: () => NOW,
  });
  assert.equal(oversizedResponse.status, 413);
  assert.deepEqual(await oversizedResponse.json(), { error: "request_too_large" });
  assert.equal(upstreamCalls, 2);
});

test("malformed client input is rejected without echo; platform line schema allows only exact fields", () => {
  assert.deepEqual(parseStockValidationLines({ lines: [stockLine()] }), [stockLine()]);
  for (const value of [
    { lines: [stockLine({ available: "100" })] },
    { lines: [stockLine({ unit: "" })] },
    { lines: [stockLine({ quantity: "0" })] },
    { lines: [stockLine({ dimensions: [{ key: "length", value: "3", unit: "m" }, { key: "length", value: "4", unit: "m" }] })] },
    { lines: [stockLine()], platform_url: "https://attacker.example" },
  ]) assert.throws(() => parseStockValidationLines(value), PublicSiteApiError);
});

test("client helper returns a uniform safe result and does not mutate the existing cart on failure", async () => {
  const cart = [cartLine(), cartLine({ id: "line-2", quantity: 0.2 })];
  saveCart(cart);
  const before = readCart();
  assert.equal(await requestStockValidation([stockLine()], async () => jsonResponse({ ok: true, next_step: "manager_confirmation" })), "success");
  assert.equal(await requestStockValidation([stockLine()], async () => jsonResponse({ error: "validation_unavailable" }, 503)), "unavailable");
  assert.equal(await requestStockValidation([stockLine()], async () => { throw new Error("offline"); }), "unavailable");
  assert.deepEqual(readCart(), before);
  assert.equal(parseStockValidationBrowserResponse(200, { ok: true, next_step: "manager_confirmation", results: [{ status: "fulfillable" }] }), "unavailable");
  assert.equal(parseStockValidationBrowserResponse(413, { error: "line_limit_exceeded", max_lines: 100 }), "line_limit_exceeded");

  const source = readFileSync(new URL("../../app/cart/cart-contents.tsx", import.meta.url), "utf8");
  const handler = source.match(/async function validateCart\(\) \{([\s\S]*?)\n  \}/u)?.[1];
  assert.ok(handler, "cart validation handler exists");
  assert.equal(handler.includes("setCart("), false, "validation success and failure preserve cart state");
  assert.equal(source.includes("quantity.available"), false);
  for (const status of ["fulfillable", "manager_confirmation_required", "verification_required", "unavailable_or_stale"]) {
    assert.equal(source.includes(status), false, `browser UI must not contain upstream status ${status}`);
  }
});

test("intake and receipt routes remain hard-disabled and never call upstream", async () => {
  configure({ feed: true, validation: true });
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return jsonResponse({}); };
  const post = await postIntake(new Request(`${ORIGIN}/api/site/intake`, { method: "POST", body: JSON.stringify({ contact: { phone: "+70000000000" } }) }));
  const receipt = await getReceipt(new Request(`${ORIGIN}/api/site/intake/receipt`, { method: "POST", headers: { origin: ORIGIN } }));
  assert.equal(post.status, 503);
  assert.deepEqual(await post.json(), { error: "intake_disabled" });
  assert.equal(receipt.status, 503);
  assert.deepEqual(await receipt.json(), { error: "intake_disabled" });
  assert.equal(calls, 0);
});

test("no client module, API response, or test fixture emits token, stock quantity or upstream status", () => {
  const root = new URL("../../", import.meta.url);
  const paths = [
    "app/catalog/catalog-browser.tsx",
    "app/cart/cart-contents.tsx",
    "app/site-catalog.ts",
    "lib/site-public-preview-fixture.ts",
  ];
  for (const relative of paths) {
    const source = readFileSync(new URL(relative, root), "utf8");
    assert.equal(source.includes("LIST_SITE_STOCK_VALIDATION_TOKEN"), false);
    assert.equal(source.includes("quantity.available"), false);
    assert.equal(source.includes("manager_confirmation_required"), false);
    assert.equal(source.includes("unavailable_or_stale"), false);
  }
  const server = readFileSync(new URL("lib/site-public-api.ts", root), "utf8");
  assert.equal(/\b(?:console|logger|appendAudit|database|crm)\s*\./iu.test(server), false);
  assert.equal(server.includes("localStorage"), false);
  assert.equal(server.includes("sessionStorage"), false);
  const cartStorage = readFileSync(new URL("app/catalog/cart-storage.ts", root), "utf8");
  assert.equal(cartStorage.includes("sessionStorage.getItem"), true);
  assert.equal(cartStorage.includes("sessionStorage.setItem"), true);
  assert.equal(cartStorage.includes("localStorage"), false);
  const clientModules = [
    "app/catalog/catalog-browser.tsx",
    "app/cart/cart-contents.tsx",
    "app/site-catalog.ts",
  ];
  for (const relative of clientModules) {
    const source = readFileSync(new URL(relative, root), "utf8");
    const runtimeImport = /import\s+(?!type\b)[^;]*from\s*["'][^"']*site-public-api["']/u;
    assert.equal(runtimeImport.test(source), false, `${relative} must not runtime-import server secrets`);
  }
});
