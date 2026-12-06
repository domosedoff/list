import { existsSync } from "node:fs";
import products from "../../app/catalog/catalog-products.json";
import { catalogFamilyPhotoKeys, catalogFamilyVisuals, selectCatalogFamilyImages } from "../../lib/site-family-images.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { correctedLarchName, familyName, matchesCatalogSelection } from "../../app/catalog/catalog-taxonomy.ts";
import { GET } from "../../app/api/site/catalog/route.ts";
import { PLATFORM_CONTRACT_ACK } from "../../lib/site-public-api.ts";
import { parsePublishedContent } from "../../lib/site-content.ts";
import { syntheticSiteCatalogPreview } from "../../lib/site-public-preview-fixture.ts";

const imageId = "0a78d949-8bda-4844-b9d6-6772709cfd26";

test("R4 families group presentation only; task and old/new spelling filter the exact identities", () => {
  assert.equal(familyName("Планкен (прямой)"), familyName("Планкен (косой)"));
  assert.equal(familyName("Вагонка(штиль)"), "Вагонка");
  assert.equal(correctedLarchName("Листвинница · строганая"), "Лиственница · строганая");
  for (const species of ["Листвинница", "Лиственница"]) {
    const row = { sku: "EXACT-001", kind: "timber", category: "Палубная доска", species };
    assert.equal(matchesCatalogSelection(row, { task: "terrace", material: "Лиственница" }), true);
    assert.equal(matchesCatalogSelection(row, { task: "indoorFloor" }), false);
    for (const task of ["facade", "ceiling", "falseBeams"]) assert.equal(matchesCatalogSelection(row, { task }), false);
  }
});

test("published CMS carries only exact opaque image IDs and escaped-as-text R4 copy", () => {
  const fields = { "home.pickerTitle": "<script> inert </script>" };
  assert.deepEqual(parsePublishedContent({ ok: true, version: 1, fields, images: {}, skuImages: { "EXACT-1": imageId } }),
    { fields, images: {}, skuImages: { "EXACT-1": `/api/site/content/${imageId}` } });
  assert.equal(parsePublishedContent({ ok: true, version: 1, fields, images: {}, skuImages: { "EXACT-1": "https://example.com/img" } }), null);
});

test("catalog joins photos after unique fresh variant matching: identical SKU/dimension/price coverage, no absent photo SKU leak", async (t) => {
  const vars = {
    LIST_SITE_RETAIL_FEED_ENABLED: "true", LIST_SITE_CONTENT_FEED_ENABLED: "true",
    LIST_SITE_API_CONTRACT_VERSION: PLATFORM_CONTRACT_ACK, LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID: "a".repeat(32), LIST_SITE_ORIGIN: "https://list.example", LIST_SITE_MAX_FEED_AGE_SECONDS: "60",
  };
  const backups = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
    for (const [key, value] of Object.entries(backups)) value === undefined ? delete process.env[key] : process.env[key] = value;
  });
  Object.assign(process.env, vars);
  const { freshness, ...offerings } = syntheticSiteCatalogPreview();
  assert.equal(freshness, "fresh");
  offerings.valid_until = new Date(Date.now() + 30_000).toISOString();
  const [outOfFeed, withPhoto] = offerings.items;
  offerings.items.shift();
  let publishPhotos = false;
  globalThis.fetch = async (url) => String(url).endsWith("/content") ? Response.json({
    ok: true, version: 1, fields: {}, images: {},
    ...(publishPhotos ? { skuImages: { [outOfFeed.sku]: imageId, [withPhoto.sku]: imageId } } : {}),
  }) : Response.json({ ok: true, ...offerings });
  const baseline = await (await GET()).json();
  publishPhotos = true;
  const after = await (await GET()).json();
  assert.equal(after.catalog.items.length, 266);
  assert.deepEqual(after.catalog, baseline.catalog);
  assert.deepEqual(after.products.map(({ photo, ...product }) => product), baseline.products);
  assert.deepEqual(after.products.filter((product) => product.photo).map(({ sku, photo }) => [sku, photo]),
    [[withPhoto.sku, `/api/site/content/${imageId}`]]);
  assert.equal(after.products.some(({ sku }) => sku === outOfFeed.sku), false);
  assert.doesNotMatch(JSON.stringify(after.products), /Листвинница/u);
});

test("all catalog families have safe illustrated fallbacks and optional CMS family media", () => {
  const used = [...new Set(products.products.map((product) => familyName(product.category)))];
  assert.equal(catalogFamilyPhotoKeys.length, 14);
  assert.equal(new Set(catalogFamilyPhotoKeys).size, 14);
  assert.deepEqual(used.sort(), Object.keys(catalogFamilyVisuals).sort());
  for (const { illustration } of Object.values(catalogFamilyVisuals)) {
    assert.ok(existsSync(new URL(`../../public/images/${illustration}`, import.meta.url)), illustration);
  }
  const image = parsePublishedContent({
    ok: true, version: 2, fields: {}, images: { "catalog.terrace-board.photo": imageId, "catalog.unapproved.photo": imageId, "home.heroPhoto": imageId },
  });
  assert.deepEqual(selectCatalogFamilyImages(image.images), { "catalog.terrace-board.photo": `/api/site/content/${imageId}` });
  assert.equal(parsePublishedContent({
    ok: true, version: 2, fields: {}, images: { "catalog.terrace-board.photo": "https://example.com/photo" },
  }), null);
});
