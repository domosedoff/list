import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importCatalog, openDatabase } from '../../../../kb-prod-reconcile-final-20261023/src/db.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = resolve(here, '../20261124-r6/source/app/catalog/catalog-products.json');
const outputPath = resolve(here, 'catalog-import.json');
if (existsSync(outputPath)) throw new Error(`Refusing to overwrite ${outputPath}`);

const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes.toString('utf8'));
const products = source.products;
assert.equal(products.length, 244, 'Unexpected r6 catalog size');
assert.equal(new Set(products.map((item) => item.sku)).size, products.length, 'Duplicate or missing SKU');

const profileKey = (item) => JSON.stringify([item.kind, item.category, item.species || '']);
const profiles = new Map();
for (const item of products) profiles.set(profileKey(item), item);
assert.equal(profiles.size, 21, 'Unexpected catalog profile count');

const sourceHash = createHash('sha256').update(sourceBytes).digest('hex');
const sourceRef = `local-file:20261124-r6/catalog-products.json#sha256=${sourceHash}`;
const profileId = (key) => `site-profile:${createHash('sha256').update(key).digest('hex').slice(0, 24)}`;
const items = [];

for (const [key, sample] of profiles) {
  const id = profileId(key);
  items.push({
    kind: 'category',
    external_id: id,
    name: [sample.species, sample.category].filter(Boolean).join(' · '),
    facts: { source_kind: sample.kind, species: sample.species || null, category: sample.category },
    needs_owner_input: false
  });
}

for (const product of products) {
  if (product.kind === 'timber') {
    assert.ok(product.dimensions && Number.isFinite(product.lengthM) && product.grade, `Incomplete timber variant: ${product.sku}`);
  }
  const variant = [
    product.dimensions,
    product.lengthLabel,
    product.grade ? `Сорт ${product.grade}` : null
  ].filter(Boolean);
  items.push({
    kind: 'product',
    external_id: product.sku,
    name: [product.title, ...variant].join(' · '),
    category_external_id: profileId(profileKey(product)),
    facts: {
      site_sku: product.sku,
      site_kind: product.kind,
      category: product.category,
      species: product.species || null,
      dimensions: product.dimensions,
      length_m: product.lengthM,
      length_label: product.lengthLabel,
      grade: product.grade,
      source_unit: product.unit,
      specs: product.specs
    },
    needs_owner_input: true,
    notes: ['ERP item/variant link is not verified; do not map automatically.']
  });
}

const payload = {
  format: 'kb-catalog-import/v1',
  source_ref: sourceRef,
  extraction: {
    manifest: {
      source: sourceRef,
      source_file_sha256: sourceHash,
      generated_from: 'local r6 static catalog JSON; not an HTTP crawl',
      catalog_complete: false
    },
    pages: [],
    items,
    entities: [],
    relations: [],
    errors: []
  }
};

const forbiddenKey = /^(?:price|price_raw|price_normalized|availability|stock|reserve|reservation|lot|batch|balance)$/i;
function assertNoOperationalValues(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert.ok(!forbiddenKey.test(key), `Forbidden operational field: ${key}`);
    assertNoOperationalValues(child);
  }
}
assertNoOperationalValues(payload);
assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 2 * 1024 * 1024, 'Payload exceeds catalog import route limit');

const db = openDatabase(':memory:');
try {
  db.prepare(`INSERT INTO companies(id, slug, name, status, industry_profile, timezone, created_at)
    VALUES ('synthetic', 'synthetic', 'Synthetic', 'setup', 'general', 'Europe/Moscow', ?)`).run(new Date().toISOString());
  importCatalog(db, { companyId: 'synthetic', payload, sourceRef, autoApply: true });
  const imported = db.prepare(`SELECT kind, external_id, category_id, attributes_json
    FROM catalog_items WHERE company_id = 'synthetic'`).all();
  const importedProducts = imported.filter((item) => item.kind === 'product');
  const importedCategories = imported.filter((item) => item.kind === 'category');
  assert.equal(importedProducts.length, 244, 'Catalog importer did not retain every SKU');
  assert.equal(importedCategories.length, 21, 'Catalog importer did not retain every profile category');
  assert.equal(new Set(importedProducts.map((item) => item.external_id)).size, 244, 'Importer duplicated or lost SKU IDs');
  assert.ok(importedProducts.every((item) => item.category_id), 'A product is missing its profile category');
  assert.equal(db.prepare(`SELECT COUNT(*) AS count FROM catalog_observations WHERE company_id = 'synthetic'`).get().count, 0, 'Unexpected price/availability observations');
} finally {
  db.close();
}

writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({
  output: outputPath,
  source_sha256: sourceHash,
  site_skus: products.length,
  profile_categories: profiles.size,
  package_items: items.length,
  verification: 'PASS: synthetic in-memory catalog import; all SKU keys and categories retained; no dynamic observations'
}, null, 2));
