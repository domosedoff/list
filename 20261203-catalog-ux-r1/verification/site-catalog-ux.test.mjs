import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import productsData from "../source/app/catalog/catalog-products.json" with { type: "json" };
import previewVariants from "../source/lib/site-public-preview-variants.json" with { type: "json" };
import { displayCategory, groupCatalogProfiles } from "../source/app/catalog/catalog-taxonomy.ts";

const products = productsData.products;

test("current assortment preserves 267 unique SKU identities without price or stock fields", () => {
  assert.equal(products.length, 267);
  assert.equal(new Set(products.map((product) => product.sku)).size, 267);
  for (const product of products) {
    assert.deepEqual(Object.keys(product).sort(), [
      "category", "dimensions", "grade", "image", "kind", "lengthLabel", "lengthM", "sku", "species", "specs", "title", "unit",
    ]);
    assert.ok(!("price" in product));
    assert.ok(!("quantity" in product));
    assert.ok(!("stock" in product));
    assert.ok(!("available" in product));
  }
});

test("only the approved wagonka punctuation duplicate is normalized for display", () => {
  assert.equal(displayCategory("Вагонка(штиль)"), "Вагонка (штиль)");
  assert.equal(displayCategory("Вагонка (штиль)"), "Вагонка (штиль)");
  assert.equal(displayCategory("Рейка декоративная"), "Рейка декоративная");
  assert.equal(displayCategory("Террасная доска"), "Террасная доска");

  const groups = groupCatalogProfiles(products);
  const wagonka = groups.filter((group) => group.category === "Вагонка (штиль)");
  assert.equal(wagonka.length, 1);
  assert.equal(wagonka[0].variants.length, 56);
  assert.deepEqual(new Set(wagonka[0].variants.map((item) => item.category)), new Set(["Вагонка (штиль)", "Вагонка(штиль)"]));
});

test("Брусок is one selectable family while every selected combination keeps its source SKU", () => {
  const groups = groupCatalogProfiles(products);
  const bars = groups.filter((group) => group.category === "Брусок");
  assert.equal(bars.length, 1);
  assert.ok(new Set(bars[0].variants.map((item) => item.species)).size > 1);
  assert.equal(new Set(bars[0].variants.map((item) => item.sku)).size, bars[0].variants.length);
  for (const variant of bars[0].variants) {
    assert.ok(variant.sku);
    assert.ok(variant.dimensions);
    assert.ok(variant.lengthM > 0);
  }
});

test("different rail, planken, deck and flooring categories remain separate identities", () => {
  const categories = new Set(groupCatalogProfiles(products).map((group) => group.category));
  for (const category of [
    "Рейка", "Рейка декоративная", "Рейка строительная",
    "Планкен", "Планкен (косой)", "Планкен (прямой)", "Термо косой", "Термопланкен(косой)",
    "Палубная доска", "Террасная доска", "Пол", "Паркет",
  ]) assert.ok(categories.has(category), `Missing distinct category: ${category}`);
});

test("development preview fixture covers exact identities but contains no inventory or real prices", () => {
  assert.equal(previewVariants.length, 267);
  assert.equal(new Set(previewVariants.map((item) => item.sku)).size, 267);
  assert.deepEqual(Object.keys(previewVariants[0]).sort(), ["base_uom", "dimensions", "kind", "sku"]);
  for (const item of previewVariants) {
    assert.ok(["м2", "шт", "уп"].includes(item.base_uom));
    assert.ok(Array.isArray(item.dimensions));
    assert.ok(!("quantity" in item));
    assert.ok(!("available" in item));
    assert.ok(!("price" in item));
  }
});

test("catalog shows the no-photo state and synthetic fixture is development-only", () => {
  const component = readFileSync(new URL("../source/app/catalog/catalog-browser.tsx", import.meta.url), "utf8");
  const route = readFileSync(new URL("../source/app/api/site/catalog/route.ts", import.meta.url), "utf8");
  assert.match(component, /Фото пока нет/u);
  assert.doesNotMatch(component, /next\/image|PROFILE_IMAGES|CATEGORY_IMAGES/u);
  assert.match(route, /process\.env\.NODE_ENV === "development" && process\.env\.LIST_SITE_SYNTHETIC_FIXTURE === "all"/u);
});
