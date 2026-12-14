import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { GET as getCatalog } from "../../app/api/site/catalog/route.ts";
import { POST as postStockValidation } from "../../app/api/site/stock-validation/route.ts";
import { syntheticSiteRetailPreview } from "../../lib/site-public-preview-fixture.ts";
import {
  PLATFORM_API_CONTRACT_SHA256,
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MAPPING_CONTRACT_SHA256,
  PLATFORM_RELEASE_MANIFEST_SHA256,
} from "../../lib/site-public-api.ts";
import {
  buildStockValidationRequest,
  filterPublishedProducts,
  findPublishedVariant,
  formatRetailPrice,
  requestStockValidation,
} from "../../lib/site-checkout.ts";
import { readCart, saveCart } from "../../app/catalog/cart-storage.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ORIGIN = "https://list.example.test";
const PUBLIC_ID = "a".repeat(32);
const TOKEN = "A".repeat(43);
const samplePreview = syntheticSiteRetailPreview().items[0];
const SKU = samplePreview.sku;
const ACK = `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`;
const ENV_KEYS = [
  "NODE_ENV",
  "LIST_SITE_SYNTHETIC_FIXTURE",
  "LIST_SITE_RETAIL_FEED_ENABLED",
  "LIST_SITE_STOCK_VALIDATION_ENABLED",
  "LIST_SITE_API_CONTRACT_VERSION",
  "LIST_SITE_API_BASE_URL",
  "LIST_SITE_PUBLIC_ID",
  "LIST_SITE_ORIGIN",
  "LIST_SITE_MAX_FEED_AGE_SECONDS",
  "LIST_SITE_STOCK_VALIDATION_TOKEN",
];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

function assertNoPrivateStockFields(value) {
  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      pending.push(...current);
      continue;
    }
    if (!current || typeof current !== "object") continue;
    for (const [key, child] of Object.entries(current)) {
      assert.equal(/^(?:quantity|available|availability|stock|warehouse_id|erp_item_id|wholesale|supplier_cost|generic_price|legacy_price)$/iu.test(key), false, `forbidden field: ${key}`);
      pending.push(child);
    }
  }
}

function restoreEnvironment() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  globalThis.fetch = originalFetch;
  saveCart([]);
}

test("an exact current timber SKU runs from synthetic retail catalog through the cart and private validator", async () => {
  const staticCatalog = JSON.parse(readFileSync(path.join(root, "app/catalog/catalog-products.json"), "utf8"));
  const product = staticCatalog.products.find((item) => item.sku === SKU);
  assert.ok(product, `${SKU} must remain in the exact frozen display catalog`);
  assert.equal(product.dimensions, "50 × 50 мм");
  assert.equal(product.lengthM, 3);
  const exactDimensions = samplePreview.dimensions;

  try {
    process.env.NODE_ENV = "development";
    process.env.LIST_SITE_SYNTHETIC_FIXTURE = "true";
    let catalogNetworkCalls = 0;
    globalThis.fetch = async () => {
      catalogNetworkCalls += 1;
      throw new Error("network disabled in synthetic catalog test");
    };

    const rawFixture = syntheticSiteRetailPreview();
    assert.equal(rawFixture.items.length, 1);
    assert.equal(rawFixture.items[0].sku, SKU);
    assert.deepEqual(rawFixture.items[0].dimensions, exactDimensions);
    assertNoPrivateStockFields(rawFixture);

    const catalogResponse = await getCatalog();
    const browserCatalog = await catalogResponse.json();
    assert.equal(catalogResponse.status, 200);
    assert.equal(browserCatalog.mode, "synthetic");
    assert.deepEqual(browserCatalog.catalog.items.map((item) => item.sku), [SKU]);
    assert.deepEqual(browserCatalog.products.map((item) => item.sku), [SKU]);
    assert.deepEqual(browserCatalog.catalog.items[0].dimensions, exactDimensions);
    assert.equal(catalogNetworkCalls, 0, "synthetic mode must not call the platform");
    assertNoPrivateStockFields(browserCatalog);
    assert.equal(JSON.stringify(browserCatalog).includes(TOKEN), false);

    const visibleProducts = filterPublishedProducts(
      browserCatalog.products,
      browserCatalog.catalog.freshness,
      browserCatalog.mode,
      browserCatalog.catalog.items,
    );
    assert.deepEqual(visibleProducts.map((item) => item.sku), [SKU]);
    const retailItem = findPublishedVariant(browserCatalog.catalog.items, product);
    assert.equal(retailItem?.price.amount_kopecks, 123450);
    assert.equal(formatRetailPrice(retailItem), `1 234,50 ₽ / ${retailItem.price.basis_unit}`);

    const cardSource = readFileSync(path.join(root, "app/catalog/catalog-browser.tsx"), "utf8");
    assert.match(cardSource, /feedStatus === "fresh" && feedItem \?/u);
    assert.match(cardSource, /<span>Длина<\/span>[\s\S]*<span>Цена<\/span>/u);
    assert.doesNotMatch(cardSource, /Цена обновлена|Каталог платформы на|Розничная цена/u);
    assert.match(cardSource, /formatRetailPrice\(feedItem\)/u);
    assert.match(cardSource, /sku: selected\.sku/u);
    assert.match(cardSource, /unit: unitLabel/u);
    assert.match(cardSource, /ЛОКАЛЬНЫЙ ТЕСТ: показаны синтетические позиции и цены/u);

    const cartLine = {
      id: "r28-synthetic-cart-line",
      sku: SKU,
      title: product.title,
      dimensions: product.dimensions,
      length: product.lengthLabel,
      lengthM: product.lengthM,
      grade: product.grade ?? "",
      quantity: 0.15,
      unit: "м²",
      boards: 1,
      roundedQuantity: 0.15,
      finishes: [],
      color: "",
    };
    saveCart([cartLine]);
    const cartBeforeValidation = readCart();
    const productsBySku = new Map([[SKU, product]]);
    const built = buildStockValidationRequest(cartBeforeValidation, productsBySku, browserCatalog.catalog.items);
    assert.equal(built.blocked, false);
    assert.deepEqual(built.lines, [{ sku: SKU, dimensions: exactDimensions, quantity: "0.15", unit: retailItem.price.basis_unit }]);

    process.env.LIST_SITE_RETAIL_FEED_ENABLED = "true";
    process.env.LIST_SITE_STOCK_VALIDATION_ENABLED = "true";
    process.env.LIST_SITE_API_CONTRACT_VERSION = ACK;
    process.env.LIST_SITE_API_BASE_URL = "https://kb.complexmedia.ru";
    process.env.LIST_SITE_PUBLIC_ID = PUBLIC_ID;
    process.env.LIST_SITE_ORIGIN = ORIGIN;
    process.env.LIST_SITE_MAX_FEED_AGE_SECONDS = "60";
    process.env.LIST_SITE_STOCK_VALIDATION_TOKEN = TOKEN;

    const upstreamStatuses = ["fulfillable", "manager_confirmation_required", "verification_required"];
    let upstreamStatus = upstreamStatuses[0];
    let failUpstream = false;
    const upstreamCalls = [];
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), `https://kb.complexmedia.ru/api/public/site/${PUBLIC_ID}/stock-validation`);
      assert.equal(init.method, "POST");
      assert.equal(init.redirect, "manual");
      assert.equal(init.credentials, "omit");
      const headers = new Headers(init.headers);
      assert.equal(headers.get("authorization"), `Bearer ${TOKEN}`);
      assert.equal(headers.get("origin"), ORIGIN);
      const payload = JSON.parse(String(init.body));
      assert.deepEqual(payload, { lines: built.lines });
      upstreamCalls.push({ method: init.method, payload });
      if (failUpstream) throw new Error(`Bearer ${TOKEN}; available=91; status=fulfillable`);
      const now = Date.now();
      return jsonResponse({
        ok: true,
        checked_at: new Date(now - 100).toISOString(),
        valid_until: new Date(now + 4800).toISOString(),
        results: [{ line_index: 0, status: upstreamStatus }],
      });
    };

    let lastBrowserResponse;
    let lastBrowserBody;
    const browserFetch = async (url, init) => {
      assert.equal(url, "/api/site/stock-validation");
      const headers = new Headers(init.headers);
      headers.set("origin", ORIGIN);
      headers.set("sec-fetch-site", "same-origin");
      const request = new Request(new URL(url, ORIGIN), { ...init, headers });
      lastBrowserResponse = await postStockValidation(request);
      lastBrowserBody = await lastBrowserResponse.clone().json();
      return lastBrowserResponse;
    };

    const browserBodies = [];
    for (const status of upstreamStatuses) {
      upstreamStatus = status;
      const result = await requestStockValidation(built.lines, browserFetch);
      const diagnostic = `BFF status ${lastBrowserResponse?.status}; body ${JSON.stringify(lastBrowserBody)}; upstream calls ${upstreamCalls.length}`;
      assert.equal(result, "success", diagnostic);
      const body = lastBrowserBody;
      assert.deepEqual(body, { ok: true, next_step: "manager_confirmation" });
      assertNoPrivateStockFields(body);
      assert.equal(JSON.stringify(body).includes(TOKEN), false);
      assert.equal(JSON.stringify(body).includes(status), false);
      browserBodies.push(JSON.stringify(body));
      assert.deepEqual(readCart(), cartBeforeValidation, "successful validation does not mutate the cart");
    }
    assert.equal(new Set(browserBodies).size, 1);

    failUpstream = true;
    assert.equal(await requestStockValidation(built.lines, browserFetch), "unavailable");
    const failureBody = lastBrowserBody;
    assert.deepEqual(failureBody, { error: "validation_unavailable" });
    assertNoPrivateStockFields(failureBody);
    assert.equal(JSON.stringify(failureBody).includes(TOKEN), false);
    assert.equal(JSON.stringify(failureBody).includes("fulfillable"), false);
    assert.equal(JSON.stringify(failureBody).includes("91"), false);
    assert.deepEqual(readCart(), cartBeforeValidation, "validation failure preserves the cart");
    assert.equal(upstreamCalls.length, 4);

    const cartSource = readFileSync(path.join(root, "app/cart/cart-contents.tsx"), "utf8");
    assert.match(cartSource, /buildStockValidationRequest\(cart, productsBySku, feed\.items\)/u);
    assert.match(cartSource, /requestStockValidation\(validation\.lines, fetch/u);
    const validateCartBody = cartSource.match(/async function validateCart\(\) \{([\s\S]*?)\n  \}/u)?.[1];
    assert.ok(validateCartBody, "cart validation handler exists");
    assert.doesNotMatch(validateCartBody, /\bsetCart\s*\(/u);
    assert.match(validateCartBody, /Корзина оставлена без изменений/u);
  } finally {
    restoreEnvironment();
  }
});
