import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { GET as getSiteCatalog } from "../../20261129-public-site-api-adapter-r28-positive-cart-validation/source/app/api/site/catalog/route.ts";
import {
  filterPublishedProducts,
  findPublishedVariant,
  formatRetailPrice,
} from "../../20261129-public-site-api-adapter-r28-positive-cart-validation/source/lib/site-checkout.ts";
import {
  PLATFORM_API_CONTRACT_SHA256,
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MAPPING_CONTRACT_SHA256,
  PLATFORM_RELEASE_MANIFEST_SHA256,
} from "../../20261129-public-site-api-adapter-r28-positive-cart-validation/source/lib/site-public-api.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const candidateRoot = path.resolve(here, "../../20261129-public-site-api-adapter-r28-positive-cart-validation");
const sourceRoot = path.join(candidateRoot, "source");
const R28_MANIFEST_SHA256 = "cf470aff440348235d6e029995534adb25f8cd1ca79fcde8045cae19c5add131";
const SOURCE_PINS = {
  "source/app/api/site/catalog/route.ts": "e8b2d59c996f8b1787a847c0580fa6c158c598da44276d1f1e9d3396e78e2168",
  "source/app/catalog/catalog-browser.tsx": "98f5c5b7c6d0b230f1e6be5543d9ace39cb8cade84524cc63a62b4ad429a1121",
  "source/app/catalog/catalog-products.json": "df97ddc9ef2b8f970b4b5770750be2cc38cfa51222f1d1b90993fa13f0cc28ee",
  "source/lib/site-checkout.ts": "ee84d3c0424754ef306d442882688e9ce69a607b526d3470641dc90802e328fb",
  "source/lib/site-public-api.ts": "6b3c761df8c9ab9365e0614c35ef4c27626d674c1c4d87af443bd5d457c712a7",
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (relative) => readFileSync(path.join(sourceRoot, relative), "utf8");
const staticCatalog = JSON.parse(read("app/catalog/catalog-products.json"));

function platformItem(sku, priceKopecks, asOf) {
  return {
    sku,
    name: "Synthetic platform product",
    dimensions: [
      { key: "length", value: "3", unit: "m" },
      { key: "thickness", value: "50", unit: "mm" },
      { key: "width", value: "50", unit: "mm" },
    ],
    price: {
      amount_kopecks: priceKopecks,
      currency: "RUB",
      basis_unit: "м²",
      updated_at: asOf,
    },
  };
}

test("R28 public catalog returns selected retail price, displays it for the exact card, and hides an empty feed", async () => {
  const manifestBytes = readFileSync(path.join(candidateRoot, "R28_READINESS_MANIFEST.json"));
  assert.equal(sha256(manifestBytes), R28_MANIFEST_SHA256, "frozen R28 manifest pin");
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  assert.equal(manifest.deployment_allowed, false);
  for (const [relative, expectedSha] of Object.entries(SOURCE_PINS)) {
    const entry = manifest.files.find((file) => file.path === relative);
    assert.ok(entry, `R28 manifest entry: ${relative}`);
    assert.equal(entry.sha256, expectedSha, `manifest pin: ${relative}`);
    assert.equal(sha256(readFileSync(path.join(candidateRoot, relative))), expectedSha, `source bytes: ${relative}`);
  }

  assert.equal(PLATFORM_CONTRACT_VERSION, "site-publication-sale-tiers-zero-stock-20261128-r3-owner-rounding");
  assert.equal(PLATFORM_RELEASE_MANIFEST_SHA256, "cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08");
  assert.equal(PLATFORM_API_CONTRACT_SHA256, "d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e");
  assert.equal(PLATFORM_MAPPING_CONTRACT_SHA256, "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7");

  const product = staticCatalog.products.find((row) => row.sku === "41KM-0015");
  assert.ok(product, "exact synthetic display product exists in R28 static metadata");
  assert.equal(product.dimensions, "50 × 50 мм");
  assert.equal(product.lengthM, 3);

  const env = {
    LIST_SITE_RETAIL_FEED_ENABLED: "true",
    LIST_SITE_STOCK_VALIDATION_ENABLED: "false",
    LIST_SITE_API_CONTRACT_VERSION: `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`,
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID: "A".repeat(32),
    LIST_SITE_ORIGIN: "https://list.example.test",
    LIST_SITE_MAX_FEED_AGE_SECONDS: "60",
  };
  const previousEnv = new Map(Object.keys(env).map((key) => [key, process.env[key]]));
  const previousFetch = globalThis.fetch;
  let request;
  const asOf = new Date(Date.now() - 1_000).toISOString();
  const validUntil = new Date(Date.now() + 60_000).toISOString();
  const selectedRetailRow = platformItem(product.sku, 123450, asOf);

  try {
    for (const [key, value] of Object.entries(env)) process.env[key] = value;
    globalThis.fetch = async (url, init) => {
      request = { url: String(url), init };
      return new Response(JSON.stringify({ ok: true, as_of: asOf, valid_until: validUntil, items: [selectedRetailRow] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const positiveResponse = await getSiteCatalog();
    const positive = await positiveResponse.json();
    assert.equal(positiveResponse.status, 200);
    assert.equal(request.url, `https://kb.complexmedia.ru/api/public/site/${"A".repeat(32)}/catalog`);
    assert.equal(request.init.redirect, "manual");
    assert.equal(new Headers(request.init.headers).get("authorization"), null);
    assert.equal(positive.mode, "live");
    assert.equal(positive.catalog.freshness, "fresh");
    assert.deepEqual(positive.catalog.items, [selectedRetailRow]);
    assert.deepEqual(positive.products.map((row) => row.sku), [product.sku]);

    const visibleProducts = filterPublishedProducts(positive.products, positive.catalog.freshness, positive.mode, positive.catalog.items);
    assert.deepEqual(visibleProducts.map((row) => row.sku), [product.sku]);
    const cardPrice = findPublishedVariant(positive.catalog.items, visibleProducts[0]);
    assert.ok(cardPrice);
    assert.equal(cardPrice.price.amount_kopecks, 123450);
    assert.equal(formatRetailPrice(cardPrice), "1\u00a0234,50 ₽ / м²");

    const cardSource = read("app/catalog/catalog-browser.tsx");
    assert.match(cardSource, /filterPublishedProducts\(feed\.products, feed\.status, feed\.mode, feed\.items\)/u);
    assert.match(cardSource, /feedStatus === "fresh" && feedItem \?/u);
    assert.match(cardSource, /<strong>\{formatRetailPrice\(feedItem\)\}<\/strong>/u);
    assert.match(cardSource, /Пока нет опубликованных позиций\./u);

    const forbidden = /\b(quantity|available|availability|stock|wholesale|supplier_cost|purchase_cost|generic_price|legacy_price|warehouse_id|erp_item_id)\b/iu;
    assert.doesNotMatch(JSON.stringify(positive), forbidden, "browser-facing catalog contains no stock, cost, other tier, or ERP fields");

    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, as_of: asOf, valid_until: validUntil, items: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    const emptyResponse = await getSiteCatalog();
    const empty = await emptyResponse.json();
    assert.equal(emptyResponse.status, 200);
    assert.deepEqual(empty.catalog.items, []);
    assert.deepEqual(empty.products, []);
    assert.deepEqual(filterPublishedProducts(empty.products, empty.catalog.freshness, empty.mode, empty.catalog.items), []);
    assert.equal(JSON.stringify(empty).includes(product.sku), false);
    assert.doesNotMatch(JSON.stringify(empty), forbidden);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of previousEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
