import assert from "node:assert/strict";
import test from "node:test";
import { photosForVariant } from "../../app/catalog/variant-photos.ts";
import { readFileSync } from "node:fs";

const path = (n) => `/api/site/content/00000000-0000-4000-8000-00000000000${n}`;
const selected = { sku: "FIRST", kind: "timber", category: "Deck", species: "Larch", grade: "AB", photo: path(1) };
const row = (sku, n, props = {}) => ({ ...selected, sku, photo: path(n), ...props });

test("gallery changes with species and grade, never inherits another material, grade or profile", () => {
  const same = row("LONG", 2);
  const grade = row("OTHER-GRADE", 3, { grade: "C" });
  const species = row("OTHER-SPECIES", 4, { species: "Pine" });
  const profile = row("OTHER-PROFILE", 5, { category: "Cladding" });
  const duplicate = row("DUPLICATE", 1);
  const rows = [same, grade, species, profile, duplicate];
  assert.deepEqual(photosForVariant(selected, rows), [{ src: path(1), exact: true }, { src: path(2), exact: false }]);
  assert.deepEqual(photosForVariant(grade, rows), [{ src: path(3), exact: true }]);
  assert.deepEqual(photosForVariant(species, rows), [{ src: path(4), exact: true }]);
  assert.deepEqual(photosForVariant({ ...selected, photo: undefined }, [grade, species, profile]), []);
  assert.deepEqual(photosForVariant({ ...selected, photo: undefined }, [same]), [{ src: path(2), exact: false }]);
});

test("only local published asset URLs are accepted; unspecified materials use only exact images", () => {
  assert.deepEqual(photosForVariant({ ...selected, photo: "https://example.org/img" }, []), []);
  assert.deepEqual(photosForVariant({ ...selected, photo: undefined, grade: null }, [row("NO-GRADE", 2, {grade: null})]), []);
  assert.deepEqual(photosForVariant({ ...selected, photo: undefined, kind: "hardware" }, [row("OTHER", 2, {kind: "hardware"})]), []);
});

test("only the outer category grid changes columns; opened cards stay side-by-side until mobile", () => {
  const css = readFileSync(new URL("../../app/catalog/catalog.module.css", import.meta.url), "utf8");
  assert.match(css, /\.categoryGroups \{ grid-template-columns: repeat\(3,/u);
  const cardRules = [...css.matchAll(/\.productCard\s*\{[^}]*grid-template-columns:([^;]+);/gu)].map((m) => m[1].trim());
  assert.deepEqual(cardRules, ["minmax(0, 1.1fr) minmax(240px, .9fr)", "minmax(0, 1fr)"]);
});
