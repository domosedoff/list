import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import productsData from "../../app/catalog/catalog-products.json" with { type: "json" };
import previewVariants from "../../lib/site-public-preview-variants.json" with { type: "json" };
import { displayCategory, groupCatalogProfiles } from "../../app/catalog/catalog-taxonomy.ts";
import { catalogIllustration } from "../../app/catalog/catalog-illustrations.ts";

const products = productsData.products;

test("current assortment preserves 267 unique SKU identities without price or stock fields", () => {
  assert.equal(products.length, 267);
  assert.equal(new Set(products.map((product) => product.sku)).size, 267);
  assert.equal(new Set(products.map((product) => product.category)).size, 19, "source category links remain intact");
  for (const product of products) {
    assert.deepEqual(Object.keys(product).sort(), [
      "category", "dimensions", "grade", "kind", "lengthLabel", "lengthM", "sku", "species", "specs", "title", "unit",
    ]);
    assert.ok(!("price" in product));
    assert.ok(!("image" in product));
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

test("catalog illustrations are explicitly labelled, local, and match exact profile and species", () => {
  const component = readFileSync(new URL("../../app/catalog/catalog-browser.tsx", import.meta.url), "utf8");
  const route = readFileSync(new URL("../../app/api/site/catalog/route.ts", import.meta.url), "utf8");
  assert.match(component, /Фото пока нет/u);
  assert.match(component, /Иллюстрация профиля/u);
  assert.match(component, /Внешний вид и цвет условны/u);
  assert.match(component, /catalogIllustration\(selected\.category, selected\.species\)/u);
  assert.match(component, /Подтверждённые варианты отделки для этой позиции пока не опубликованы/u);
  assert.doesNotMatch(component, /FINISH_OPTIONS|Покраска|брашировка|Масло|PROFILE_IMAGES|CATEGORY_IMAGES/u);
  assert.match(route, /process\.env\.NODE_ENV === "development" && process\.env\.LIST_SITE_SYNTHETIC_FIXTURE === "all"/u);
  assert.match(component, /synthetic && process\.env\.NODE_ENV === "development"/u);
  for (const product of products) {
    const image = catalogIllustration(product.category, product.species);
    assert.ok(image && /^\/images\/[a-z0-9/-]+\.(png|webp)$/u.test(image), product.sku);
    assert.ok(existsSync(new URL("../../public" + image, import.meta.url)), image);
  }
  assert.notEqual(catalogIllustration("Брусок", "Листвинница"), catalogIllustration("Брусок", "Хвоя(ель,сосна)"));
  assert.equal(catalogIllustration("Брусок", "неизвестная порода"), null);
  assert.equal(catalogIllustration("неизвестный профиль", null), null);
});

test("Docker context excludes nested candidates and prunes synthetic fixture files before runtime copy", () => {
  const dockerIgnore = readFileSync(new URL("../../.dockerignore", import.meta.url), "utf8");
  const dockerfile = readFileSync(new URL("../../deploy/Dockerfile", import.meta.url), "utf8");
  assert.match(dockerIgnore, /^\/2026\*\//mu);
  assert.match(dockerIgnore, /^\*\*\/2026\*\//mu);
  assert.match(dockerIgnore, /^\/2026\*\.json$/mu);
  const rootCandidateMetadata = readdirSync(new URL("../../", import.meta.url)).filter((name) => /^2026.*\.json$/u.test(name));
  assert.ok(rootCandidateMetadata.length > 0);
  assert.ok(rootCandidateMetadata.every((name) => name.startsWith("2026")), "root readiness metadata is covered by the dockerignore filename pattern");
  assert.match(dockerIgnore, /^verification\//mu);
  assert.match(dockerIgnore, /^release-evidence\//mu);
  const prune = dockerfile.indexOf("rm -f lib/site-public-preview-fixture.ts lib/site-public-preview-variants.json");
  const runtimeCopy = dockerfile.indexOf("COPY --from=build --chown=node:node /app ./");
  assert.ok(prune >= 0 && runtimeCopy > prune, "runtime image is copied only after fixture removal");
  assert.match(dockerfile, /test ! -e lib\/site-public-preview-fixture\.ts/u);
  assert.match(dockerfile, /test ! -e lib\/site-public-preview-variants\.json/u);
});
