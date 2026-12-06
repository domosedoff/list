import { existsSync } from "node:fs";
import products from "../../app/catalog/catalog-products.json";
import { catalogFamilyPhotoKeys, catalogFamilyVisuals, selectCatalogFamilyImages } from "../../lib/site-family-images.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { correctedLarchName, familyName, groupCatalogProfiles, groupCatalogSubtypes, isPublicCatalogCategory, matchesCatalogSelection, priorityFamilies, sortCatalogFamilies } from "../../app/catalog/catalog-taxonomy.ts";
import { oilPriceList, resolveOilSelection } from "../../app/catalog/oil-price-list.ts";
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

test("public category order, subtype labels and legacy filters leave exact variant identities intact", () => {
  const expected = ["Планкен", "Вагонка", "Палубная / террасная доска", "Брусок", "Паркет", "Крепёж", "Масло"];
  const productRows = products.products.filter(({ category }) => isPublicCatalogCategory(category));
  const names = [...new Set(["Рейка", ...priorityFamilies])].sort(sortCatalogFamilies);
  assert.deepEqual(names, [...expected, "Рейка"]);
  const selected = (family) => productRows.filter((item) => matchesCatalogSelection(item, { family }));
  const groups = (family) => groupCatalogSubtypes(groupCatalogProfiles(selected(family)));
  assert.deepEqual(groups("Планкен").map(({ label }) => label).filter(Boolean), ["Планкен прямой", "Планкен косой", "Термопланкен"]);
  assert.deepEqual(groups("Палубная / террасная доска").map(({ label }) => label), ["Гладкая", "Вельвет"]);
  assert.deepEqual(selected("Палубная доска"), selected("Террасная доска"));
  for (const name of ["Планкен", "Палубная / террасная доска"]) {
    assert.deepEqual(groups(name).flatMap(({ profiles }) => profiles.flatMap(({ variants }) => variants.map(({ sku }) => sku))).sort(),
      selected(name).map(({ sku }) => sku).sort());
  }
  assert.deepEqual(selected("Крашеная 245(3001)"), []);
});

test("oil prices are per package and the zero-stock row is omitted", () => {
  assert.equal(oilPriceList.length, 11);
  assert.equal(oilPriceList.flatMap(({ packages }) => packages).length, 29);
  assert.deepEqual(oilPriceList.find(({ code }) => code === "425").packages.at(-1), ["10 л", 21800]);
  assert.equal(oilPriceList.find(({ code }) => code === "285").packages.some(([pack]) => pack === "2,5 л"), false);
});

test("oil selectors keep a valid volume and fall back only to a real price-list variant", () => {
  const rows = oilPriceList.filter(({ code }) => code);
  const pick = (title, code, pack) => resolveOilSelection(rows, { title, code, pack });
  const first = pick("", "", "");
  assert.equal(first.row.code, "425");
  assert.deepEqual(first.size, ["0,37 л", 1350]);
  const facade = pick("Масло для фасада", "280", "10 л");
  assert.deepEqual(facade.compounds.map(({ code }) => code), ["280", "285"]);
  assert.deepEqual(facade.size, ["10 л", 26400]);
  assert.deepEqual(pick(facade.row.title, "285", "10 л").size, ["10 л", 35700]);
  assert.deepEqual(pick(facade.row.title, "285", "2,5 л").size, ["0,75 л", 3400]);
  assert.deepEqual(resolveOilSelection(oilPriceList.filter(({ code }) => !code), { title: "", code: "", pack: "100 мм" }).size, ["100 мм", 1250]);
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
  assert.equal(after.catalog.items.length, 263);
  assert.deepEqual(after.catalog, baseline.catalog);
  assert.deepEqual(after.products.map(({ photo, ...product }) => product), baseline.products);
  assert.deepEqual(after.products.filter((product) => product.photo).map(({ sku, photo }) => [sku, photo]),
    [[withPhoto.sku, `/api/site/content/${imageId}`]]);
  assert.equal(after.products.some(({ sku }) => sku === outOfFeed.sku), false);
  assert.doesNotMatch(JSON.stringify(after.products), /Листвинница/u);
});

test("all catalog families have safe illustrated fallbacks and optional CMS family media", () => {
  const used = [...new Set([...priorityFamilies, ...products.products.filter(({ category }) => isPublicCatalogCategory(category)).map((product) => familyName(product.category))])];
  assert.equal(catalogFamilyPhotoKeys.length, 15);
  assert.equal(new Set(catalogFamilyPhotoKeys).size, 15);
  for (const family of used) assert.ok(Object.hasOwn(catalogFamilyVisuals, family), family);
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
