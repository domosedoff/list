import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { GET as getSiteCatalog } from "../source/app/api/site/catalog/route.ts";
import {
  PLATFORM_API_CONTRACT_SHA256,
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MAPPING_CONTRACT_SHA256,
  PLATFORM_RELEASE_MANIFEST_SHA256,
} from "../source/lib/site-public-api.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const staticCatalog = JSON.parse(readFileSync(path.join(root, "source/app/catalog/catalog-products.json"), "utf8"));
const TOKENLESS_ENV = {
  LIST_SITE_RETAIL_FEED_ENABLED: "true",
  LIST_SITE_STOCK_VALIDATION_ENABLED: "false",
  LIST_SITE_API_CONTRACT_VERSION: `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`,
  LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
  LIST_SITE_PUBLIC_ID: "A".repeat(32),
  LIST_SITE_ORIGIN: "https://list.example.test",
  LIST_SITE_MAX_FEED_AGE_SECONDS: "60",
};

function platformItem(sku, dimensions, amountKopecks, name = `Fixture ${sku}`) {
  return {
    sku,
    name,
    dimensions,
    price: { amount_kopecks: amountKopecks, currency: "RUB", basis_unit: "м²", updated_at: new Date(Date.now() - 1000).toISOString() },
  };
}

function exactDimensions(product) {
  const match = product.dimensions.match(/(\d+(?:[.,]\d+)?)\s*[×xх]\s*(\d+(?:[.,]\d+)?)/iu);
  assert.ok(match, `fixture needs parsed dimensions: ${product.sku}`);
  return [
    { key: "length", value: String(product.lengthM), unit: "m" },
    { key: "thickness", value: match[1], unit: "mm" },
    { key: "width", value: match[2], unit: "mm" },
  ];
}

async function withCatalogResponse(items) {
  const oldEnv = new Map();
  for (const [key, value] of Object.entries(TOKENLESS_ENV)) {
    oldEnv.set(key, process.env[key]);
    process.env[key] = value;
  }
  const oldFetch = globalThis.fetch;
  const asOf = new Date(Date.now() - 1000).toISOString();
  const validUntil = new Date(Date.now() + 60_000).toISOString();
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, as_of: asOf, valid_until: validUntil, items }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    const response = await getSiteCatalog();
    return { response, body: await response.json() };
  } finally {
    globalThis.fetch = oldFetch;
    for (const [key, value] of oldEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("unmatched platform price rows are absent from the complete browser BFF response", async () => {
  const unmatched = platformItem(
    "SYNTH-WOOD-001",
    [
      { key: "length", value: "3", unit: "m" },
      { key: "thickness", value: "50", unit: "mm" },
      { key: "width", value: "100", unit: "mm" },
    ],
    98765432,
    "UNMATCHED-PLATFORM-ROW-DO-NOT-SERIALIZE",
  );
  assert.equal(staticCatalog.products.some((product) => product.sku === unmatched.sku), false);

  const unmatchedOnly = await withCatalogResponse([unmatched]);
  assert.equal(unmatchedOnly.response.status, 200);
  assert.deepEqual(unmatchedOnly.body.products, []);
  assert.deepEqual(unmatchedOnly.body.catalog.items, []);
  assert.equal(JSON.stringify(unmatchedOnly.body).includes(unmatched.sku), false);
  assert.equal(JSON.stringify(unmatchedOnly.body).includes(unmatched.name), false);
  assert.equal(JSON.stringify(unmatchedOnly.body).includes(String(unmatched.price.amount_kopecks)), false);
});

test("browser catalog items and display cards contain the same unique exact SKU/dimension matches", async () => {
  const product = staticCatalog.products[0];
  const exact = platformItem(product.sku, exactDimensions(product), 12345, product.title);
  const unmatched = platformItem(
    "SYNTH-WOOD-001",
    [
      { key: "length", value: "3", unit: "m" },
      { key: "thickness", value: "50", unit: "mm" },
      { key: "width", value: "100", unit: "mm" },
    ],
    98765432,
    "UNMATCHED-PLATFORM-ROW-DO-NOT-SERIALIZE",
  );
  const { response, body } = await withCatalogResponse([exact, unmatched]);
  assert.equal(response.status, 200);
  assert.deepEqual(body.catalog.items.map((item) => item.sku), [product.sku]);
  assert.deepEqual(body.products.map((item) => item.sku), [product.sku]);
  assert.deepEqual(Object.keys(body.catalog).sort(), ["as_of", "freshness", "items", "valid_until"]);
  assert.equal(JSON.stringify(body).includes(unmatched.sku), false);
  assert.equal(JSON.stringify(body).includes(unmatched.name), false);
  assert.equal(JSON.stringify(body).includes(String(unmatched.price.amount_kopecks)), false);
  assert.equal(JSON.stringify(body).includes("available"), false);
  assert.equal(JSON.stringify(body).includes("wholesale"), false);
  assert.equal(JSON.stringify(body).includes("supplier_cost"), false);
});
