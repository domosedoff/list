import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { isPublicCatalogCategory } from "../../app/catalog/catalog-taxonomy.ts";
import { GET as getCatalog } from "../../app/api/site/catalog/route.ts";
import { buildStockValidationRequest, filterPublishedProducts, findPublishedVariant } from "../../lib/site-checkout.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const previewVariants = JSON.parse(readFileSync(path.join(root, "lib/site-public-preview-variants.json"), "utf8"));
const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  fixture: process.env.LIST_SITE_SYNTHETIC_FIXTURE,
};
const originalFetch = globalThis.fetch;

function assertNoStockData(value) {
  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      pending.push(...current);
      continue;
    }
    if (!current || typeof current !== "object") continue;
    for (const [key, child] of Object.entries(current)) {
      assert.equal(/^(?:quantity|available|availability|stock|in_stock|stock_status)$/iu.test(key), false, `stock field leaked: ${key}`);
      pending.push(child);
    }
  }
}

test("public assortment hides only painted boards and keeps exact identity, canonical feed UOM, and server-only availability", async () => {
  const staticCatalog = JSON.parse(readFileSync(path.join(root, "app/catalog/catalog-products.json"), "utf8"));
  const timber = staticCatalog.products.find((product) => product.kind === "timber");
  assert.ok(timber, "current assortment contains timber variants");
  const previewVariant = previewVariants.find((variant) => variant.sku === timber.sku);
  assert.ok(previewVariant, "server-only verified dimensions/UOM exist for selected SKU");

  try {
    process.env.NODE_ENV = "development";
    process.env.LIST_SITE_SYNTHETIC_FIXTURE = "all";
    globalThis.fetch = async () => { throw new Error("network disabled in catalog UX test"); };

    const response = await getCatalog();
    const browser = await response.json();
    assert.equal(response.status, 200);
    assert.equal(browser.mode, "synthetic");
    const hidden = staticCatalog.products.filter(({ category }) => !isPublicCatalogCategory(category)).map(({ sku }) => sku);
    assert.equal(hidden.length, 3);
    const expectedSkus = staticCatalog.products.map(({ sku }) => sku).filter((sku) => !hidden.includes(sku)).sort();
    assert.deepEqual(browser.products.map(({ sku }) => sku).sort(), expectedSkus);
    assert.deepEqual(browser.catalog.items.map(({ sku }) => sku).sort(), expectedSkus);
    const publicProduct = browser.products.find((product) => product.sku === timber.sku);
    assert.deepEqual(publicProduct, timber);
    assert.equal(Object.hasOwn(publicProduct, "image"), false);
    assertNoStockData(browser);

    const visibleProducts = filterPublishedProducts(browser.products, browser.catalog.freshness, browser.mode, browser.catalog.items);
    assert.equal(visibleProducts.length, 264);

    const staticOnly = filterPublishedProducts(staticCatalog.products, "fresh", "live", []);
    assert.deepEqual(staticOnly, [], "the static assortment is never a price/feed fallback");
    assert.deepEqual(filterPublishedProducts(browser.products, "loading", null, []), []);
    assert.deepEqual(filterPublishedProducts(browser.products, "error", null, browser.catalog.items), []);
    assert.deepEqual(filterPublishedProducts(browser.products, "stale", "live", browser.catalog.items), []);
    assert.deepEqual(filterPublishedProducts(browser.products, "fresh", "live", []), [], "no current exact retail rows means no visible product");

    const onePricedVariant = filterPublishedProducts(browser.products, "fresh", "live", browser.catalog.items.slice(0, 1));
    assert.equal(onePricedVariant.length, 1, "only the single exact current price can activate a product");
    assert.equal(onePricedVariant[0].sku, browser.catalog.items[0].sku);

    const exactFeedItem = findPublishedVariant(browser.catalog.items, timber);
    assert.ok(exactFeedItem);
    assert.equal(exactFeedItem.price.basis_unit, previewVariant.base_uom);
    assert.deepEqual(exactFeedItem.dimensions, previewVariant.dimensions);

    const line = {
      sku: timber.sku,
      dimensions: timber.dimensions,
      lengthM: timber.lengthM,
      unit: "м²", // UI label; must not replace the exact API token.
      quantity: 0.15,
    };
    const built = buildStockValidationRequest([line], new Map([[timber.sku, timber]]), browser.catalog.items);
    assert.equal(built.blocked, false);
    assert.deepEqual(built.lines, [{
      sku: timber.sku,
      dimensions: previewVariant.dimensions,
      quantity: "0.15",
      unit: exactFeedItem.price.basis_unit,
    }]);

    const noExactFeed = buildStockValidationRequest([line], new Map([[timber.sku, timber]]), []);
    assert.deepEqual(noExactFeed, { lines: [], blocked: true, error: "invalid_cart" });

    const wrongDimensions = { ...timber, dimensions: "999 × 999 мм" };
    const mismatched = buildStockValidationRequest([line], new Map([[timber.sku, wrongDimensions]]), browser.catalog.items);
    assert.deepEqual(mismatched, { lines: [], blocked: true, error: "invalid_cart" });
  } finally {
    if (originalEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv.nodeEnv;
    if (originalEnv.fixture === undefined) delete process.env.LIST_SITE_SYNTHETIC_FIXTURE;
    else process.env.LIST_SITE_SYNTHETIC_FIXTURE = originalEnv.fixture;
    globalThis.fetch = originalFetch;
  }
});

test("production cannot enable the local synthetic fixture even when its flag is set", async () => {
  const keys = ["NODE_ENV", "LIST_SITE_SYNTHETIC_FIXTURE", "LIST_SITE_RETAIL_FEED_ENABLED", "LIST_SITE_STOCK_VALIDATION_ENABLED", "LIST_SITE_API_CONTRACT_VERSION", "LIST_SITE_API_BASE_URL", "LIST_SITE_PUBLIC_ID", "LIST_SITE_ORIGIN", "LIST_SITE_MAX_FEED_AGE_SECONDS", "LIST_SITE_STOCK_VALIDATION_TOKEN"];
  const saved = new Map(keys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  try {
    for (const key of keys) delete process.env[key];
    process.env.NODE_ENV = "production";
    process.env.LIST_SITE_SYNTHETIC_FIXTURE = "all";
    globalThis.fetch = async () => { upstreamCalls += 1; throw new Error("network disabled in production guard test"); };
    const response = await getCatalog();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "catalog_unavailable" });
    assert.equal(upstreamCalls, 0);
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    globalThis.fetch = originalFetch;
  }
});
