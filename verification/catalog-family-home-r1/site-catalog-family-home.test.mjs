import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import productsData from "../../app/catalog/catalog-products.json" with { type: "json" };
import previewVariants from "../../lib/site-public-preview-variants.json" with { type: "json" };
import categoryCrosswalk from "../../release-evidence/catalog-family-home-r1/CATEGORY_CROSSWALK.json" with { type: "json" };
import variantCrosswalk from "../../release-evidence/catalog-family-home-r1/SKU_VARIANT_CROSSWALK.json" with { type: "json" };
import {
  buildCatalogNavigation,
  catalogProfileKey,
  displayCategory,
  groupCatalogFamilies,
  groupCatalogProfiles,
  mergeCatalogNavigation,
  sourceMaterialOptions,
} from "../../app/catalog/catalog-taxonomy.ts";

const products = productsData.products;
const navigation = buildCatalogNavigation(products);

test("public source snapshot preserves 267 unique SKUs and contains no prices or inventory", () => {
  assert.equal(products.length, 267);
  assert.equal(new Set(products.map((product) => product.sku)).size, 267);
  assert.equal(new Set(products.map((product) => product.category)).size, 19);
  for (const product of products) {
    assert.deepEqual(Object.keys(product).sort(), [
      "category", "dimensions", "grade", "kind", "lengthLabel", "lengthM", "sku", "species", "specs", "title", "unit",
    ]);
    for (const forbidden of ["price", "quantity", "stock", "available", "image", "erp_id"]) {
      assert.equal(forbidden in product, false, `${product.sku} includes ${forbidden}`);
    }
  }
});

test("only the approved wagonka punctuation variant is normalized for display", () => {
  assert.equal(displayCategory("Вагонка(штиль)"), "Вагонка (штиль)");
  assert.equal(displayCategory("Вагонка (штиль)"), "Вагонка (штиль)");
  assert.equal(displayCategory("Рейка декоративная"), "Рейка декоративная");
  const wagonka = groupCatalogProfiles(products).filter((profile) => profile.category === "Вагонка (штиль)");
  assert.equal(wagonka.length, 1);
  assert.equal(wagonka[0].variants.length, 56);
  assert.deepEqual(wagonka[0].sourceCategories.sort(), ["Вагонка (штиль)", "Вагонка(штиль)"]);
});

test("family grouping preserves exact source categories and SKU variants", () => {
  const profiles = groupCatalogProfiles(products);
  const sourceCategories = new Set(products.map((product) => product.category));
  const retainedCategories = new Set(profiles.flatMap((profile) => profile.sourceCategories));
  assert.deepEqual([...retainedCategories].sort(), [...sourceCategories].sort());

  const families = groupCatalogFamilies(products);
  const family = (label) => families.find((item) => item.kind === "timber" && item.label === label);
  const bars = family("Брусок");
  assert.ok(bars);
  assert.equal(bars.profiles.length, 1);
  assert.ok(bars.profiles[0].variants.some((item) => item.species === "Хвоя(ель,сосна)"));
  assert.ok(bars.profiles[0].variants.some((item) => item.species === "Листвинница"));
  assert.equal(new Set(bars.profiles[0].variants.map((item) => item.sku)).size, bars.profiles[0].variants.length);

  const planken = family("Планкен");
  assert.deepEqual(planken?.profiles.map((profile) => profile.sourceCategories[0]).sort(), [
    "Планкен", "Планкен (косой)", "Планкен (прямой)",
  ]);
  assert.ok(planken?.profiles.some((profile) => profile.category === "Планкен — профиль не указан"));

  const rail = family("Рейка");
  assert.deepEqual(rail?.profiles.map((profile) => profile.sourceCategories[0]).sort(), [
    "Рейка", "Рейка декоративная", "Рейка строительная",
  ]);
  for (const label of ["Термо косой", "Термопланкен(косой)", "Палубная доска", "Террасная доска"]) assert.ok(family(label));
  assert.equal(families.some((item) => item.label === "Фальшбалки"), false);
});

test("material filter options preserve exact source spelling and do not split combined species", () => {
  const materials = sourceMaterialOptions(products);
  assert.ok(materials.includes("Хвоя(ель,сосна)"));
  assert.ok(materials.includes("Листвинница"));
  assert.equal(materials.includes("Ель"), false);
  assert.equal(materials.includes("Сосна"), false);
  assert.deepEqual(categoryCrosswalk.source_copy_decisions, [{
    source_value: "Листвинница",
    state: "unresolved",
    handling: "Preserve exact source text in the snapshot, SKU crosswalk and material filter; do not normalize it for display or identity matching until the owner confirms copy wording.",
  }]);
});

test("server passes a navigation-only DTO without any SKU or product facts", () => {
  for (const family of navigation) {
    assert.deepEqual(Object.keys(family).sort(), ["key", "kind", "label", "profiles", "sourceCategories"]);
    for (const profile of family.profiles) {
      assert.deepEqual(Object.keys(profile).sort(), ["category", "key", "kind", "materials", "sourceCategories"]);
      assert.ok(profile.sourceCategories.length > 0);
      assert.equal("variants" in profile, false);
    }
  }
  const serialized = JSON.stringify(navigation);
  for (const forbidden of ["sku", "dimensions", "lengthM", "lengthLabel", "grade", "unit", "price", "stock", "quantity", "erp_id"]) {
    assert.equal(serialized.includes(forbidden), false, `navigation DTO contains ${forbidden}`);
  }
});

test("bound variant crosswalk retains every exact SKU, source category, dimension, length and unit", () => {
  assert.equal(variantCrosswalk.source_sku_count, 267);
  assert.equal(variantCrosswalk.source_category_count, 19);
  assert.equal(variantCrosswalk.display_only, true);
  assert.equal(variantCrosswalk.rows.length, products.length);
  assert.equal(new Set(variantCrosswalk.rows.map((row) => row.sku)).size, products.length);

  const expectedRows = groupCatalogFamilies(products).flatMap((family) => family.profiles.flatMap((profile) => profile.variants.map((product) => ({
    sku: product.sku,
    source_category: product.category,
    source_species: product.species ?? null,
    source_dimensions: product.dimensions ?? null,
    source_grade: product.grade ?? null,
    source_length_m: product.lengthM ?? null,
    source_length_label: product.lengthLabel ?? null,
    source_unit: product.unit ?? null,
    display_family: family.label,
    display_profile: profile.category,
  })))).sort((left, right) => left.sku.localeCompare(right.sku, "en"));
  assert.deepEqual(variantCrosswalk.rows, expectedRows);
});

test("only exact fresh feed variants populate their source profile; all other states clear rows", () => {
  const source = products.find((item) => item.category === "Планкен (прямой)");
  const activeRow = { ...source };
  const targetKey = catalogProfileKey(source.kind, source.category);
  const fresh = mergeCatalogNavigation(navigation, [activeRow], "fresh");
  const activeProfile = fresh.flatMap((family) => family.profiles).find((profile) => profile.key === targetKey);
  assert.deepEqual(activeProfile?.variants, [activeRow]);

  for (const status of ["loading", "stale", "error"]) {
    const shell = mergeCatalogNavigation(navigation, [activeRow], status);
    assert.equal(shell.length, navigation.length);
    assert.equal(shell.flatMap((family) => family.profiles).flatMap((profile) => profile.variants).length, 0);
    assert.ok(shell.flatMap((family) => family.profiles).some((profile) => profile.key === targetKey));
  }
});

test("homepage only links approved category pairs and source-backed selectors", () => {
  const home = readFileSync(new URL("../../app/page.tsx", import.meta.url), "utf8");
  assert.match(home, /name="species"/u);
  assert.match(home, /name="profile"/u);
  assert.match(home, /Профиль \/ тип/u);
  assert.match(home, /\["Террасная доска", "Палубная доска"\]/u);
  assert.match(home, /\["Паркет", "Пол"\]/u);
  assert.doesNotMatch(home, /Фасад|Потолок|Фальшбалки|Крашеная 245/u);
});

test("stale/error catalog keeps only safe labels and suppresses cart/purchase actions", () => {
  const browser = readFileSync(new URL("../../app/catalog/catalog-browser.tsx", import.meta.url), "utf8");
  assert.match(browser, /mergeCatalogNavigation\(navigation, visibleProducts, feed\.status\)/u);
  assert.match(browser, /feedStatus === "fresh" && Boolean\(feedItem\)/u);
  assert.match(browser, /Каталог и цены временно недоступны/u);
  assert.match(browser, /Нет опубликованных вариантов/u);
  assert.match(browser, /feed\.status === "fresh" && <Link className=\{styles\.cartShortcut\}/u);
  assert.match(browser, /feed\.status === "fresh" && lastAdded/u);
});

test("development preview fixture has exact identities but no price or inventory fields", () => {
  assert.equal(previewVariants.length, 267);
  assert.equal(new Set(previewVariants.map((item) => item.sku)).size, 267);
  assert.deepEqual(Object.keys(previewVariants[0]).sort(), ["base_uom", "dimensions", "kind", "sku"]);
  for (const item of previewVariants) {
    assert.ok(["м2", "шт", "уп"].includes(item.base_uom));
    assert.ok(Array.isArray(item.dimensions));
    for (const forbidden of ["quantity", "available", "price", "stock"]) assert.equal(forbidden in item, false);
  }
});

test("product details keep no-photo state and synthetic fixture remains development-only", () => {
  const component = readFileSync(new URL("../../app/catalog/catalog-browser.tsx", import.meta.url), "utf8");
  const route = readFileSync(new URL("../../app/api/site/catalog/route.ts", import.meta.url), "utf8");
  assert.match(component, /Фото пока нет/u);
  assert.doesNotMatch(component, /Покраска|брашировка|Масло|PROFILE_IMAGES|CATEGORY_IMAGES/u);
  assert.doesNotMatch(component, /next\/image/u);
  assert.match(route, /process\.env\.NODE_ENV === "development" && process\.env\.LIST_SITE_SYNTHETIC_FIXTURE === "all"/u);
  assert.match(component, /synthetic && process\.env\.NODE_ENV === "development"/u);
});

test("manifest Docker ignore and image build still exclude verification and dated candidate data", () => {
  const dockerIgnore = readFileSync(new URL("../../.dockerignore", import.meta.url), "utf8");
  const dockerfile = readFileSync(new URL("../../deploy/Dockerfile", import.meta.url), "utf8");
  assert.match(dockerIgnore, /^\/2026\*\//mu);
  assert.match(dockerIgnore, /^\*\*\/2026\*\//mu);
  assert.match(dockerIgnore, /^verification\//mu);
  assert.match(dockerIgnore, /^release-evidence\//mu);
  const prune = dockerfile.indexOf("rm -f lib/site-public-preview-fixture.ts lib/site-public-preview-variants.json");
  const runtimeCopy = dockerfile.indexOf("COPY --from=build --chown=node:node /app ./");
  assert.ok(prune >= 0 && runtimeCopy > prune);
  assert.ok(readdirSync(new URL("../../", import.meta.url)).some((name) => /^2026.*\.json$/u.test(name)));
});
