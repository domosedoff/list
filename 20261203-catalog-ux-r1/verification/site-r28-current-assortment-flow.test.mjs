import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { GET as getCatalog } from "../source/app/api/site/catalog/route.ts";
import { buildStockValidationRequest, filterPublishedProducts, findPublishedVariant } from "../source/lib/site-checkout.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const previewVariants = JSON.parse(readFileSync(path.join(root, "source/lib/site-public-preview-variants.json"), "utf8"));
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

test("current 267-SKU catalog keeps exact identity, canonical feed UOM, and server-only availability", async () => {
  const staticCatalog = JSON.parse(readFileSync(path.join(root, "source/app/catalog/catalog-products.json"), "utf8"));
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
    assert.equal(browser.products.length, 267);
    assert.equal(new Set(browser.products.map((product) => product.sku)).size, 267);
    assert.equal(browser.catalog.items.length, 267);
    assert.deepEqual(browser.products.find((product) => product.sku === timber.sku), timber);
    assertNoStockData(browser);

    const visibleProducts = filterPublishedProducts(browser.products, browser.catalog.freshness, browser.mode, browser.catalog.items);
    assert.equal(visibleProducts.length, 267);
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
