import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
test("public catalog and home cannot import the old unlinked oil price list", () => {
  for (const path of ["app/catalog/catalog-browser.tsx", "app/home-family-picker.tsx"]) {
    const source = readFileSync(new URL(path, root), "utf8");
    assert.doesNotMatch(source, /oil-price-list|oil-product-cards|OilProductCards|oilPriceList/u);
  }
  for (const path of ["app/catalog/oil-price-list.ts", "app/catalog/oil-product-cards.tsx"]) {
    assert.equal(existsSync(new URL(path, root)), false);
  }
  const catalog = readFileSync(new URL("app/catalog/catalog-browser.tsx", root), "utf8");
  assert.match(catalog, /calculateLinePricing\(feedItem, selected, unitLabel, requested\)/u);
});
