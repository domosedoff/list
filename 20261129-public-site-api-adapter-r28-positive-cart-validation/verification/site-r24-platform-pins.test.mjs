import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { GET as getSiteCatalog } from "../source/app/api/site/catalog/route.ts";
import { filterPublishedProducts } from "../source/lib/site-checkout.ts";
import {
  PLATFORM_API_CONTRACT_SHA256,
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MAPPING_CONTRACT_SHA256,
  PLATFORM_RELEASE_MANIFEST_SHA256,
} from "../source/lib/site-public-api.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");
const sha256 = (relative) => createHash("sha256").update(readFileSync(path.join(root, relative))).digest("hex");
const staticCatalog = JSON.parse(read("source/app/catalog/catalog-products.json"));

function timber(sku, dimensions) {
  return { sku, kind: "timber", dimensions, lengthM: 3, unit: "м²" };
}

function item(sku, thickness, width, length = "3") {
  return {
    sku,
    name: `Fixture ${sku}`,
    dimensions: [
      { key: "length", value: length, unit: "m" },
      { key: "thickness", value: String(thickness), unit: "mm" },
      { key: "width", value: String(width), unit: "mm" },
    ],
    price: { amount_kopecks: 12500, currency: "RUB", basis_unit: "м²", updated_at: "2026-11-27T10:00:00.000Z" },
  };
}

test("only exact variants present in a fresh feed are built into public catalog cards", () => {
  const products = [
    timber("SYNTH-A", "50 × 100 мм"),
    timber("SYNTH-A", "50 × 150 мм"),
    timber("SYNTH-B", "50 × 100 мм"),
    { sku: "SYNTH-H", kind: "hardware", dimensions: null, lengthM: null, unit: "шт" },
  ];
  const publicItems = [item("SYNTH-A", 50, 100), {
    sku: "SYNTH-H", name: "Fixture hardware", dimensions: [],
    price: { amount_kopecks: 800, currency: "RUB", basis_unit: "шт", updated_at: "2026-11-27T10:00:00.000Z" },
  }];

  assert.deepEqual(filterPublishedProducts(products, "fresh", "live", publicItems), [products[0], products[3]]);
});

test("an empty positive-stock feed hides every static catalog product", () => {
  const products = [timber("SYNTH-A", "50 × 100 мм"), timber("SYNTH-B", "50 × 150 мм")];
  assert.deepEqual(filterPublishedProducts(products, "fresh", "live", []), []);
});

test("stale, failed, loading, and unavailable catalog states never fall back to static products", () => {
  const products = [timber("SYNTH-A", "50 × 100 мм")];
  const freshItem = [item("SYNTH-A", 50, 100)];
  for (const status of ["loading", "stale", "error"]) {
    assert.deepEqual(filterPublishedProducts(products, status, "live", freshItem), [], status);
  }
  assert.deepEqual(filterPublishedProducts(products, "fresh", null, freshItem), []);
  assert.deepEqual(filterPublishedProducts(products, "fresh", "unknown", freshItem), []);
});

test("duplicate exact feed identities fail closed instead of rendering an ambiguous card", () => {
  const product = timber("SYNTH-A", "50 × 100 мм");
  const duplicate = item("SYNTH-A", 50, 100);
  assert.deepEqual(filterPublishedProducts([product], "fresh", "live", [duplicate, duplicate]), []);
});

test("catalog UI groups only feed-filtered products and has no static fallback message", () => {
  const source = read("source/app/catalog/catalog-browser.tsx");
  assert.match(source, /filterPublishedProducts\(feed\.products, feed\.status, feed\.mode, feed\.items\)/u);
  assert.match(source, /for \(const product of visibleProducts\)/u);
  assert.doesNotMatch(source, /for \(const product of products\)/u);
  assert.match(source, /Каталог временно недоступен\./u);
  assert.match(source, /Пока нет опубликованных позиций\./u);
});

test("only exact positive-feed rows and their allowlisted labels reach browser catalog JSON", async () => {
  const product = staticCatalog.products[0];
  const [, thicknessText, widthText] = product.dimensions.match(/(\d+(?:[.,]\d+)?)\s*[×xх]\s*(\d+(?:[.,]\d+)?)/iu);
  const oldEnv = new Map();
  const env = {
    LIST_SITE_RETAIL_FEED_ENABLED: "true",
    LIST_SITE_STOCK_VALIDATION_ENABLED: "false",
    LIST_SITE_API_CONTRACT_VERSION: `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`,
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID: "A".repeat(32),
    LIST_SITE_ORIGIN: "https://list.example.test",
    LIST_SITE_MAX_FEED_AGE_SECONDS: "60",
  };
  for (const [key, value] of Object.entries(env)) {
    oldEnv.set(key, process.env[key]);
    process.env[key] = value;
  }
  const oldFetch = globalThis.fetch;
  const asOf = new Date(Date.now() - 1000).toISOString();
  const validUntil = new Date(Date.now() + 60_000).toISOString();
  const exactItem = {
    sku: product.sku,
    name: product.title,
    dimensions: [
      { key: "length", value: String(product.lengthM), unit: "m" },
      { key: "thickness", value: thicknessText, unit: "mm" },
      { key: "width", value: widthText, unit: "mm" },
    ],
    price: { amount_kopecks: 12345, currency: "RUB", basis_unit: "м²", updated_at: asOf },
  };
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, as_of: asOf, valid_until: validUntil, items: [exactItem] }), {
      status: 200, headers: { "content-type": "application/json" },
    });
    const positiveResponse = await getSiteCatalog();
    const positive = await positiveResponse.json();
    assert.equal(positiveResponse.status, 200);
    assert.equal(positive.products.length, 1);
    assert.deepEqual(positive.products[0], {
      sku: product.sku,
      kind: product.kind,
      category: product.category,
      title: product.title,
      species: product.species,
      dimensions: product.dimensions,
      lengthM: product.lengthM,
      lengthLabel: product.lengthLabel,
      grade: product.grade,
      unit: product.unit,
      specs: product.specs,
      image: product.image,
    });
    assert.equal(JSON.stringify(positive).includes("available"), false);
    assert.equal(JSON.stringify(positive).includes("stock"), false);
    assert.equal(JSON.stringify(positive).includes("purchase_cost"), false);
    assert.equal(JSON.stringify(positive).includes("wholesale"), false);

    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, as_of: asOf, valid_until: validUntil, items: [] }), {
      status: 200, headers: { "content-type": "application/json" },
    });
    const empty = await (await getSiteCatalog()).json();
    assert.deepEqual(empty.catalog.items, []);
    assert.deepEqual(empty.products, []);
    assert.equal(JSON.stringify(empty).includes(product.sku), false);
  } finally {
    globalThis.fetch = oldFetch;
    for (const [key, value] of oldEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("the 244-row static source is imported only in the server BFF, never a browser page or cart", () => {
  const route = read("source/app/api/site/catalog/route.ts");
  assert.match(route, /catalog-products\.json/u);
  assert.match(route, /findPublishedVariant\(catalog\.items, product\)/u);
  assert.match(route, /items: uniquePairs\.map\(\(\{ item \}\) => item\)/u);
  assert.match(route, /products: uniquePairs\.map\(\(\{ product \}\) => publicDisplayProduct\(product\)\)/u);
  for (const relative of [
    "source/app/catalog/page.tsx",
    "source/app/catalog/catalog-browser.tsx",
    "source/app/cart/cart-contents.tsx",
    "source/app/site-catalog.ts",
  ]) assert.doesNotMatch(read(relative), /catalog-products\.json|catalogData\.products/u, relative);
});

test("fresh synthetic preview is also restricted to its exact fixture rows", () => {
  const products = [timber("SYNTH-A", "50 × 100 мм"), timber("SYNTH-B", "50 × 150 мм")];
  assert.deepEqual(filterPublishedProducts(products, "fresh", "synthetic", [item("SYNTH-A", 50, 100)]), [products[0]]);
});

test("R24 pins the exact reviewed retail-tier and zero-stock platform contract", () => {
  assert.equal(PLATFORM_CONTRACT_VERSION, "site-publication-sale-tiers-zero-stock-20261128-r3-owner-rounding");
  assert.equal(PLATFORM_RELEASE_MANIFEST_SHA256, "cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08");
  assert.equal(PLATFORM_API_CONTRACT_SHA256, "d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e");
  assert.equal(PLATFORM_MAPPING_CONTRACT_SHA256, "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7");
  assert.equal(sha256("PLATFORM_R3_RELEASE_MANIFEST.json"), PLATFORM_RELEASE_MANIFEST_SHA256);
  assert.equal(sha256("PLATFORM_R3_PUBLIC_API_CONTRACT.md"), PLATFORM_API_CONTRACT_SHA256);
  assert.equal(sha256("PLATFORM_R3_PUBLIC_MAPPING_CONTRACT.md"), PLATFORM_MAPPING_CONTRACT_SHA256);
});
