import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import catalogData from "../../app/catalog/catalog-products.json" with { type: "json" };
import { groupCatalogFamilies } from "../../app/catalog/catalog-taxonomy.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sourcePath = path.join(root, "app/catalog/catalog-products.json");
const sourceBytes = readFileSync(sourcePath);
const products = catalogData.products;
const families = groupCatalogFamilies(products);
const rows = families.flatMap((family) => family.profiles.flatMap((profile) => profile.variants.map((product) => ({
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

assert.equal(rows.length, products.length);
assert.equal(new Set(rows.map((row) => row.sku)).size, products.length, "each source SKU must map exactly once");
const sourceCategoryCount = new Set(products.map((product) => product.category)).size;
const output = {
  schema_version: 1,
  candidate: "listvennitsa-catalog-family-home-r1",
  base_commit: "6ad880f752e4bcf9b5b95f7941685886af32c35a",
  source_catalog_sha256: createHash("sha256").update(sourceBytes).digest("hex"),
  source_sku_count: products.length,
  source_category_count: sourceCategoryCount,
  display_only: true,
  rows,
};
const target = path.join(root, "release-evidence/catalog-family-home-r1/SKU_VARIANT_CROSSWALK.json");
writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`, { encoding: "utf8", flag: "w" });
console.log(`wrote ${rows.length} exact SKU mappings from ${sourceCategoryCount} source categories`);
