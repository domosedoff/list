import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import {
  assertSiteOrigin,
  getPublicSiteCatalog,
  PublicSiteApiError,
  recoverPublicSiteIntakeReceipt,
  submitPublicSiteIntake,
} from "../source/lib/site-public-api.ts";
import {
  buildSiteCheckout,
  buildSiteIntakeDraft,
  canonicalUnitForDisplay,
  displayErpUnit,
  hasUnresolvedCartLines,
  matchesPublishedVariant,
} from "../source/lib/site-checkout.ts";
import { clearPendingIntake, pendingRetryNeedsReview, readPendingIntake, savePendingIntake } from "../source/app/cart/pending-intake-storage.ts";
import { syntheticSiteIntake, syntheticSiteIntakeReceipt, syntheticSitePreview } from "../source/lib/site-public-preview-fixture.ts";
import { expireSnapshotState, remainingSnapshotLifetimeMs, scheduleSnapshotExpiry, visibleSnapshotItems } from "../source/lib/site-freshness.ts";

const syntheticGuard = 'process.env.NODE_ENV === "development" && process.env.LIST_SITE_SYNTHETIC_FIXTURE === "true"';
const syntheticRoutes = [
  readFileSync(new URL("../source/app/api/site/catalog/route.ts", import.meta.url), "utf8"),
  readFileSync(new URL("../source/app/api/site/intake/route.ts", import.meta.url), "utf8"),
  readFileSync(new URL("../source/app/api/site/intake/receipt/route.ts", import.meta.url), "utf8"),
];
const cartSource = readFileSync(new URL("../source/app/cart/cart-contents.tsx", import.meta.url), "utf8");
const checkoutSource = readFileSync(new URL("../source/lib/site-checkout.ts", import.meta.url), "utf8");

const envKeys = [
  "LIST_SITE_API_ENABLED",
  "LIST_SITE_API_CONTRACT_VERSION",
  "LIST_SITE_API_BASE_URL",
  "LIST_SITE_PUBLIC_ID",
  "LIST_SITE_ORIGIN",
  "LIST_SITE_CONSENT_VERSION",
  "LIST_SITE_MAX_FEED_AGE_SECONDS",
  "LIST_SITE_SYNTHETIC_FIXTURE",
  "LIST_SITE_SYNTHETIC_FEED_STATE",
  "NODE_ENV",
];
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;

test("snapshot expires at absolute valid_until even when as_of predates the request", () => {
  const now = Date.parse("2026-11-25T12:00:30.000Z");
  const asOf = Date.parse("2026-11-25T12:00:00.000Z");
  const validUntil = Date.parse("2026-11-25T12:01:00.000Z");
  const ttl = validUntil - asOf;
  const previousRemaining = ttl - (now - now);
  assert.equal(previousRemaining, 60_000, "request-duration calculation can outlive a pre-request snapshot");
  assert.equal(remainingSnapshotLifetimeMs(validUntil, now), 30_000);
});

test("scheduled absolute expiry clears the catalog used for numeric display", () => {
  let now = 1_000;
  let scheduled;
  let nextHandle = 0;
  let feed = { status: "fresh", mode: "live", consentVersion: "privacy-v1", catalog: { items: [{ sku: "SAFE-1", price: 12, quantity: "3" }] } };
  const cancelExpiry = scheduleSnapshotExpiry(
    2_000,
    () => now,
    (callback, delayMs) => { scheduled = { handle: ++nextHandle, callback, delayMs }; return scheduled.handle; },
    () => { scheduled = undefined; },
    () => { feed = expireSnapshotState(feed, 2_000, now, "live", "privacy-v1"); },
  );

  assert.equal(scheduled.delayMs, 1_000);
  assert.equal(visibleSnapshotItems(feed.status, feed.catalog)?.[0]?.price, 12);
  now = 2_000;
  scheduled.callback();
  assert.equal(feed.status, "stale");
  assert.equal(visibleSnapshotItems(feed.status, feed.catalog), undefined);
  cancelExpiry();
});

afterEach(() => {
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  globalThis.fetch = originalFetch;
});

function configure() {
  process.env.LIST_SITE_API_ENABLED = "true";
  process.env.LIST_SITE_API_CONTRACT_VERSION = "site-publication-crm-catalog-mapping-20261126-r10@564e7e6f5a6bf350e17096e5fd068616887e295f1635068b5affc308d83b473c@0d32a80ad6813c84d4547d530432fa252cb11e3b1af5408f81c6e7799786cf96@7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7";
  process.env.LIST_SITE_API_BASE_URL = "https://platform.example.test";
  process.env.LIST_SITE_PUBLIC_ID = "public_test_id";
  process.env.LIST_SITE_ORIGIN = "https://list.complexmedia.ru";
  process.env.LIST_SITE_CONSENT_VERSION = "privacy-v1";
  process.env.LIST_SITE_MAX_FEED_AGE_SECONDS = "60";
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

function catalog(overrides = {}) {
  const now = Date.now();
  return {
    ok: true,
    as_of: new Date(now).toISOString(),
    valid_until: new Date(now + 30_000).toISOString(),
    currency: "RUB",
    items: [{
      sku: "SYNTH-WOOD-001",
      name: "Брусок",
      dimensions: [{ key: "length", value: "3", unit: "m" }, { key: "thickness", value: "50", unit: "mm" }, { key: "width", value: "50", unit: "mm" }],
      quantity: { available: "3.50", precision: 2, unit: "м2" },
      quantity_input: { mode: "base_unit", units: ["м2"], unsupported_unit_behavior: "verification_required" },
      price: { amount_minor: 14900, currency: "RUB", basis_unit: "м2" },
    }],
    ...overrides,
  };
}

function receipt(overrides = {}) {
  return {
    ok: true,
    receipt_id: "opaque-receipt-001",
    replayed: false,
    order_intake_created: true,
    status: "request_received",
    order_created: false,
    reservation_created: false,
    shortage: false,
    verification_required: false,
    ...overrides,
  };
}

function requestDraft({ mode = "base_unit", unit = "м2", quantity = 0.59, items = undefined } = {}) {
  return {
    purpose: "product_request",
    contact: { name: "Synthetic visitor", phone: "+70000000000" },
    consent: { accepted: true, version: "privacy-v1" },
    items: items ?? [{
      sku: "SYNTH-WOOD-001",
      dimensions: "must-not-be-forwarded",
      length_m: 3,
      roundedQuantity: 1,
      price: 123,
      quantity_input: { mode, quantity, unit },
      requested_options: { finish: "Шлифовка, Масло", color: "RAL 3005", grade: "AB" },
    }],
  };
}

const syntheticProduct = { sku: "SYNTH-WOOD-001", kind: "timber", dimensions: "50 × 50 мм", lengthM: 3, unit: null };
const syntheticCartLine = (overrides = {}) => ({
  id: "synthetic-line-01",
  sku: syntheticProduct.sku,
  title: "Synthetic wood",
  dimensions: "50 × 50 мм",
  length: "3 м",
  lengthM: 3,
  unit: "м²",
  quantity: 0.59,
  boards: 1,
  roundedQuantity: 0.6,
  grade: "Synthetic grade",
  finishes: ["Шлифовка"],
  color: "Synthetic color",
  ...overrides,
});

test("uses exact ERP UOM for base requests and rejects display-token substitution", () => {
  const item = catalog().items[0];
  assert.equal(matchesPublishedVariant(item, syntheticProduct), true);
  assert.equal(canonicalUnitForDisplay(item, syntheticProduct, "м²"), "м2");
  assert.equal(displayErpUnit("м2"), "м²");

  const checkout = buildSiteCheckout([syntheticCartLine()], "fresh", new Map([[item.sku, item]]), new Map([[item.sku, syntheticProduct]]));
  assert.equal(checkout.purpose, "product_request");
  assert.equal(checkout.items[0].quantity_input.unit, "м2");
  assert.equal(checkout.items[0].quantity_input.quantity, 0.59, "base-UOM request preserves the entered amount; board estimate is display-only");
  assert.notEqual(checkout.items[0].quantity_input.unit, "м²");
  assert.deepEqual(checkout.items[0].requested_options, { finish: "Шлифовка", color: "Synthetic color", grade: "Synthetic grade" });

  const repeated = buildSiteCheckout([syntheticCartLine({ quantity: 0.1, roundedQuantity: 0.3 }), syntheticCartLine({ quantity: 0.2, roundedQuantity: 0.3 })],
    "fresh", new Map([[item.sku, item]]), new Map([[item.sku, syntheticProduct]]));
  assert.equal(repeated.items[0].quantity_input.quantity, 0.3, "merged cart quantities remain plain decimals accepted by the API");

  const latinLookalike = { ...item, quantity: { ...item.quantity, unit: "m2" },
    quantity_input: { ...item.quantity_input, units: ["m2"] }, price: { ...item.price, basis_unit: "m2" } };
  assert.equal(canonicalUnitForDisplay(latinLookalike, syntheticProduct, "м²"), null);
});

test("dimension mismatch hides feed data and preserves the cart as an unverified manager request", () => {
  const item = catalog().items[0];
  const mismatch = { ...item, dimensions: item.dimensions.map((dimension) => dimension.key === "width" ? { ...dimension, value: "60" } : dimension) };
  assert.equal(matchesPublishedVariant(mismatch, syntheticProduct), false);
  const result = buildSiteCheckout([syntheticCartLine()], "fresh", new Map([[item.sku, mismatch]]), new Map([[item.sku, syntheticProduct]]));
  assert.equal(result.purpose, "product_verification_request");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].site_sku, syntheticProduct.sku);
  assert.equal(result.items[0].quantity, 0.59);
  assert.equal(result.items[0].unit, "м²");
  assert.equal(result.managerInquiry, true);

  const meterDimensions = item.dimensions.map((dimension) => dimension.key === "thickness" || dimension.key === "width"
    ? { ...dimension, value: "0.05", unit: "m" } : dimension);
  assert.equal(matchesPublishedVariant({ ...item, dimensions: meterDimensions }, syntheticProduct), true,
    "the exact same dimensions in metric base units remain a deterministic match");
});

test("linear metres use manager verification with no ERP price or stock path", () => {
  const item = catalog().items[0];
  const line = syntheticCartLine({ unit: "пог. м", quantity: 10, roundedQuantity: 12 });
  assert.equal(canonicalUnitForDisplay(item, syntheticProduct, line.unit), null);
  const result = buildSiteCheckout([line], "fresh", new Map([[item.sku, item]]), new Map([[item.sku, syntheticProduct]]));
  assert.equal(result.items[0].quantity_input.mode, "manager_verification");
  assert.equal(result.items[0].quantity_input.unit, "linear_m");
  assert.equal(result.items[0].quantity_input.quantity, 10, "linear_m preserves the visitor request and never submits a board estimate");
  assert.equal(result.managerInquiry, false);
  const stale = buildSiteCheckout([line], "stale", new Map([[item.sku, item]]), new Map([[item.sku, syntheticProduct]]));
  assert.equal(stale.purpose, "product_verification_request");
  assert.equal(stale.items[0].quantity, 10);
  assert.equal(stale.items[0].unit, "пог. м");
});

test("stale or missing feed data keeps raw cart lines for manager verification", () => {
  const item = catalog().items[0];
  const line = syntheticCartLine();
  for (const [status, items] of [["stale", new Map([[item.sku, item]])], ["fresh", new Map()]]) {
    const result = buildSiteCheckout([line], status, items, new Map([[item.sku, syntheticProduct]]));
    assert.equal(result.purpose, "product_verification_request");
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].quantity, line.quantity);
    assert.equal(result.items[0].unit, line.unit);
    assert.equal(result.managerInquiry, true);
    assert.equal(hasUnresolvedCartLines(1, result), false);
  }
  assert.equal(hasUnresolvedCartLines(0, { purpose: "contact_request", items: [] }), false);
  assert.equal(hasUnresolvedCartLines(1, { purpose: "product_request", items: [{}] }), false);
  assert.equal(buildSiteCheckout([], "error", new Map(), new Map()).managerInquiry, false);
});

test("rejects duplicate SKU rows in a catalog snapshot", async () => {
  configure();
  const row = catalog().items[0];
  globalThis.fetch = async () => jsonResponse(catalog({ items: [row, row] }));
  await assert.rejects(getPublicSiteCatalog(), (error) => error instanceof PublicSiteApiError && error.code === "invalid_upstream_response");
});

test("maps the platform catalog DTO, preserves precision, and converts kopecks", async () => {
  configure();
  let called;
  globalThis.fetch = async (url, init) => {
    called = { url: String(url), init };
    return jsonResponse(catalog());
  };

  const result = await getPublicSiteCatalog();

  assert.equal(result.freshness, "fresh");
  assert.equal(result.items[0].sku, "SYNTH-WOOD-001");
  assert.deepEqual(result.items[0].dimensions[0], { key: "length", value: "3", unit: "m" });
  assert.deepEqual(result.items[0].quantity, { available: "3.50", precision: 2, unit: "м2" });
  assert.equal(result.items[0].price.amount_minor, 14900);
  assert.equal(result.items[0].price.amount_rub, "149.00");
  assert.equal(result.items[0].price.basis_unit, "м2");
  assert.equal(called.url, "https://platform.example.test/api/public/site/public_test_id/catalog");
  assert.equal(called.init.cache, "no-store");
  assert.equal(new Headers(called.init.headers).get("origin"), "https://list.complexmedia.ru");
});

test("hides all numeric rows when as_of exceeds the local max age or valid_until expires", async () => {
  configure();
  process.env.LIST_SITE_MAX_FEED_AGE_SECONDS = "30";
  globalThis.fetch = async () => {
    const now = Date.now();
    return jsonResponse(catalog({
      as_of: new Date(now - 45_000).toISOString(),
      valid_until: new Date(now + 30_000).toISOString(),
    }));
  };
  const old = await getPublicSiteCatalog();
  assert.equal(old.freshness, "stale");
  assert.deepEqual(old.items, []);

  globalThis.fetch = async () => {
    const now = Date.now();
    return jsonResponse(catalog({
      as_of: new Date(now - 1_000).toISOString(),
      valid_until: new Date(now - 1).toISOString(),
    }));
  };
  const expired = await getPublicSiteCatalog();
  assert.equal(expired.freshness, "stale");
  assert.deepEqual(expired.items, []);
});

test("maps the platform stale snapshot error to an empty stale catalog", async () => {
  configure();
  globalThis.fetch = async () => jsonResponse({ error: "catalog_snapshot_stale" }, 503);
  const result = await getPublicSiteCatalog();
  assert.equal(result.freshness, "stale");
  assert.deepEqual(result.items, []);
  assert.equal(result.as_of, null);
});

test("accepts the exact platform r10 DTO without invented schema flags and rejects stale pins", async () => {
  configure();
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return jsonResponse(catalog()); };
  for (const stalePin of [
    "site-publication-crm-catalog-mapping-20261125-r6@d789c1b0f0b79893303c68768b786f59b0f90f5cb5fba3ed64b0ca246b9bf5d",
    "site-publication-crm-catalog-mapping-20261125-r5@cc409e7ea79820fb450be14649d318987061a9aaf58f61188aafb2a687232efa",
    "site-erp-publication-crm-intake-20261125-r2@91f9ae95cbaa4f4f1b40345b9f91331ccd8cfd5e890a22b3033b9bc95ff4dbf7",
    "site-publication-crm-catalog-mapping-20261125-r9@4dbb98eff44eceebbf95602f03e058263709e94acdcb682a64bbb15c13cd265e@4d8382ca93e2cecb36db630ef459e04a9b0d24dd8fc51605542e791483ea31ce@7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7",
  ]) {
    process.env.LIST_SITE_API_CONTRACT_VERSION = stalePin;
    await assert.rejects(getPublicSiteCatalog(), (error) => error instanceof PublicSiteApiError && error.code === "integration_disabled");
    assert.equal(calls, 0, "a stale contract pin cannot call the platform");
  }
  configure();
  const dto = catalog();
  assert.equal(Object.hasOwn(dto, "schema_version"), false, "r10 pins the contract document instead of a DTO schema_version");
  assert.equal(Object.hasOwn(dto, "freshness"), false, "freshness is derived from as_of and valid_until, not upstream copy");
  const mapped = await getPublicSiteCatalog();
  assert.equal(mapped.items[0].sku, "SYNTH-WOOD-001", "the exact r10 pin accepts the documented DTO");
});

test("an empty r10 catalog from absent exact mappings exposes no numbers and preserves manager inquiry lines", async () => {
  configure();
  globalThis.fetch = async () => jsonResponse(catalog({ items: [] }));
  const mapped = await getPublicSiteCatalog();
  assert.equal(mapped.freshness, "fresh");
  assert.deepEqual(mapped.items, []);

  const result = buildSiteCheckout([syntheticCartLine()], mapped.freshness,
    new Map(mapped.items.map((item) => [item.sku, item])), new Map([[syntheticProduct.sku, syntheticProduct]]));
  assert.equal(result.purpose, "product_verification_request");
  assert.equal(result.items[0].site_sku, syntheticProduct.sku);
  assert.equal(result.items[0].quantity, 0.59);
  assert.equal(result.managerInquiry, true);
});

test("maps r9 and documented transport errors to their contract statuses", async () => {
  configure();
  for (const [code, status] of [["invalid_website_stage", 400], ["method_not_allowed", 405], ["publication_mapping_unavailable", 503]]) {
    globalThis.fetch = async () => jsonResponse({ error: code }, status);
    await assert.rejects(getPublicSiteCatalog(), (error) => error instanceof PublicSiteApiError
      && error.code === code && error.status === status);
  }
});

test("maps product intake to the allowlisted platform DTO and preserves requested options", async () => {
  configure();
  let sent;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), init, body: JSON.parse(String(init.body)) };
    return jsonResponse(receipt({ status: "shortage_request_received", shortage: true }));
  };

  const result = await submitPublicSiteIntake(requestDraft(), "synthetic-key-0001");

  assert.equal(sent.url, "https://platform.example.test/api/public/site/public_test_id/intake");
  assert.equal(new Headers(sent.init.headers).get("origin"), "https://list.complexmedia.ru");
  assert.equal(new Headers(sent.init.headers).get("idempotency-key"), "synthetic-key-0001");
  assert.deepEqual(sent.body.lines, [{
    sku: "SYNTH-WOOD-001",
    quantity: "0.59",
    unit: "м2",
    requested_options: { finish: "Шлифовка, Масло", color: "RAL 3005", grade: "AB" },
  }]);
  assert.equal(sent.body.consent.policy_version, "privacy-v1");
  assert.equal(sent.body.website, "");
  assert.equal("dimensions" in sent.body.lines[0], false);
  assert.equal("length_m" in sent.body.lines[0], false);
  assert.equal("board_count" in sent.body.lines[0], false);
  assert.equal("price" in sent.body.lines[0], false);
  assert.equal(result.status, "shortage_request_received");
  assert.equal(result.shortage, true);
  assert.equal(result.order_created, false);
  assert.equal(result.reservation_created, false);
  assert.equal("rounded_quantity" in result, false);
  assert.equal("board_count" in result, false);
});

test("r10 verification intake preserves raw unverified cart lines and exact display options", async () => {
  configure();
  let sent;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), init, body: JSON.parse(String(init.body)) };
    return jsonResponse(receipt({ status: "verification_request_received", shortage: null, verification_required: true }));
  };
  const result = await submitPublicSiteIntake({
    purpose: "product_verification_request",
    contact: { name: "Synthetic visitor", phone: "+70000000000" },
    consent: { accepted: true, version: "privacy-v1" },
    message: "Synthetic note",
    items: [{
      site_sku: "SITE-UNKNOWN-1",
      display_name: "Доска 50 × 150 мм",
      attributes: [{ key: "Длина", value: "3", unit: "m" }],
      quantity: 10,
      unit: "пог. м",
      requested_options: { finish: "Шлифовка, Масло", color: "по согласованию", grade: "AB" },
      roundedQuantity: 12,
      price: 999,
    }],
  }, "abcdef0123456789abcdef0123456789");
  assert.equal(sent.url, "https://platform.example.test/api/public/site/public_test_id/intake");
  assert.deepEqual(sent.body.lines, [{
    site_sku: "SITE-UNKNOWN-1",
    display_name: "Доска 50 × 150 мм",
    attributes: [{ key: "Длина", value: "3", unit: "m" }],
    quantity: "10",
    unit: "пог. м",
    requested_options: { finish: "Шлифовка, Масло", color: "по согласованию", grade: "AB" },
  }]);
  assert.equal(sent.body.purpose, "product_verification_request");
  assert.equal(sent.body.lines[0].roundedQuantity, undefined);
  assert.equal(sent.body.lines[0].price, undefined);
  assert.equal(result.shortage, null);
  assert.equal(result.verification_required, true);
  assert.equal(result.order_created, false);
  assert.equal(result.reservation_created, false);
});

test("receipt recovery GET uses only the key and returns null for the contract 404", async () => {
  configure();
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse({ error: "intake_receipt_not_found" }, 404);
  };
  assert.equal(await recoverPublicSiteIntakeReceipt("abcdef0123456789abcdef0123456789"), null);
  assert.equal(request.url, "https://platform.example.test/api/public/site/public_test_id/intake/receipt");
  assert.equal(request.init.method, "GET");
  assert.equal(request.init.body, undefined);
  assert.equal(new Headers(request.init.headers).get("idempotency-key"), "abcdef0123456789abcdef0123456789");
  assert.equal(new Headers(request.init.headers).get("origin"), "https://list.complexmedia.ru");
});

test("cart raw quantity reaches the platform while the whole-board amount remains a UI estimate", async () => {
  configure();
  const item = catalog().items[0];
  const itemsBySku = new Map([[item.sku, item]]);
  const productsBySku = new Map([[syntheticProduct.sku, syntheticProduct]]);
  let sent;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init.body));
    return jsonResponse(receipt());
  };

  const baseCheckout = buildSiteCheckout(
    [syntheticCartLine({ quantity: 0.59, roundedQuantity: 0.6 })],
    "fresh", itemsBySku, productsBySku,
  );
  assert.equal(baseCheckout.items[0].quantity_input.quantity, 0.59);
  await submitPublicSiteIntake(requestDraft({ items: baseCheckout.items }), "synthetic-key-cart-base-01");
  assert.equal(sent.lines[0].quantity, "0.59");
  assert.equal(sent.lines[0].unit, "м2");
  assert.equal("rounded_quantity" in sent.lines[0], false);
  assert.equal("board_count" in sent.lines[0], false);

  const linearCheckout = buildSiteCheckout(
    [syntheticCartLine({ unit: "пог. м", quantity: 10, roundedQuantity: 12 })],
    "fresh", itemsBySku, productsBySku,
  );
  assert.equal(linearCheckout.items[0].quantity_input.mode, "manager_verification");
  assert.equal(linearCheckout.items[0].quantity_input.quantity, 10);
  await submitPublicSiteIntake(requestDraft({
    mode: "manager_verification", unit: "linear_m", items: linearCheckout.items,
  }), "synthetic-key-cart-linear-01");
  assert.equal(sent.lines[0].quantity, "10");
  assert.equal(sent.lines[0].unit, "linear_m");
  assert.equal("rounded_quantity" in sent.lines[0], false);
  assert.equal("board_count" in sent.lines[0], false);

  const cartSource = readFileSync(new URL("../source/app/cart/cart-contents.tsx", import.meta.url), "utf8");
  const catalogSource = readFileSync(new URL("../source/app/catalog/catalog-browser.tsx", import.meta.url), "utf8");
  assert.match(cartSource, /Запрос: \{formatQuantity\(line\.quantity\)\}/);
  assert.match(cartSource, /aria-label="Ориентир по целым доскам">≈ \{formatQuantity\(line\.roundedQuantity\)\}/);
  assert.match(cartSource, /Цена указана за м²; наличие и запрос сверяются по введённым м²\. ≈ — ориентир по целым доскам; отгрузку подтвердит менеджер\./);
  assert.match(catalogSource, /Цена указана за м², наличие сверяется по введённым м²\. Округление ≈ до целых досок — ориентир; отгрузку подтвердит менеджер\./);
  assert.match(cartSource, /Number\(line\.quantity\) > Number\(item\.quantity\.available\)/);
  assert.doesNotMatch(cartSource, /Number\(line\.roundedQuantity\) > Number\(item\.quantity\.available\)/);
  assert.equal(0.59 > 0.59, false, "0.59 m² requested against 0.59 m² available is sufficient under the ERP base-unit contract");
  assert.equal(0.6 > 0.59, true, "whole-board estimate is not the ERP quantity and must not drive shortage");
  assert.doesNotMatch(cartSource, /aria-label="К заказу"/);
});

test("sends linear metres only as manager verification and preserves replay receipt", async () => {
  configure();
  let sent;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init.body));
    return jsonResponse(receipt({
      replayed: true,
      status: "verification_request_received",
    shortage: null,
      verification_required: true,
    }));
  };

  const result = await submitPublicSiteIntake(requestDraft({
    mode: "manager_verification",
    unit: "linear_m",
    quantity: "3",
  }), "synthetic-key-replay-01");

  assert.equal(sent.lines[0].quantity, "3");
  assert.equal(sent.lines[0].unit, "linear_m");
  assert.equal(sent.lines[0].requested_options.color, "RAL 3005");
  assert.equal(result.replayed, true);
  assert.equal(result.verification_required, true);
  assert.equal(result.shortage, null);
});

test("accepts only positive plain decimal quantities for every request unit", async () => {
  configure();
  let calls = 0;
  let sent;
  globalThis.fetch = async (_url, init) => {
    calls += 1;
    sent = JSON.parse(String(init.body));
    return jsonResponse(receipt({
      status: "verification_request_received",
      shortage: null,
      verification_required: true,
    }));
  };

  for (const [mode, unit] of [["base_unit", "м2"], ["manager_verification", "linear_m"]]) {
    for (const quantity of ["0", "-1", "abc", "1e3", "1.1234567891"]) {
      await assert.rejects(
        submitPublicSiteIntake(requestDraft({ mode, unit, quantity }), `invalid-quantity-${mode}-${quantity}-01`),
        (error) => error instanceof PublicSiteApiError && error.code === "invalid_request" && error.status === 400,
      );
    }
  }
  assert.equal(calls, 0, "invalid quantities are rejected before the site calls the platform");

  const boundary = await submitPublicSiteIntake(requestDraft({
    mode: "manager_verification",
    unit: "linear_m",
    quantity: "0.000000001",
  }), "valid-linear-decimal-boundary-01");
  assert.equal(calls, 1);
  assert.equal(sent.lines[0].quantity, "0.000000001");
  assert.equal(sent.lines[0].unit, "linear_m");
  assert.equal(boundary.status, "verification_request_received");
  assert.equal(boundary.shortage, null);
});

test("rejects an intake response without a receipt and inconsistent verification state", async () => {
  configure();
  globalThis.fetch = async () => jsonResponse({
    ok: true,
    replayed: false,
    status: "verification_request_received",
    shortage: false,
    verification_required: true,
    order_created: false,
    reservation_created: false,
  });
  await assert.rejects(
    submitPublicSiteIntake(requestDraft({ mode: "manager_verification", unit: "linear_m" }), "synthetic-key-invalid-01"),
    (error) => error instanceof PublicSiteApiError && error.code === "invalid_upstream_response",
  );
});

test("requires order_intake_created before accepting a platform success receipt", async () => {
  configure();
  const invalid = receipt();
  delete invalid.order_intake_created;
  globalThis.fetch = async () => jsonResponse(invalid);
  await assert.rejects(
    submitPublicSiteIntake(requestDraft(), "synthetic-key-no-intake-marker-01"),
    (error) => error instanceof PublicSiteApiError && error.code === "invalid_upstream_response",
  );
});

test("pending storage keeps only a 128-bit key, contains no request PII, and uses a review gate", () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
  const createdAt = Date.parse("2026-11-25T12:00:00.000Z");
  const record = savePendingIntake(storage, () => "0123456789abcdef0123456789abcdef", () => createdAt);
  assert.deepEqual(readPendingIntake(storage), { kind: "pending", record });
  assert.equal(pendingRetryNeedsReview(record, createdAt + 24 * 60 * 60 * 1000 - 1), false);
  assert.equal(pendingRetryNeedsReview(record, createdAt + 24 * 60 * 60 * 1000), true);
  const unchanged = savePendingIntake(storage, () => { throw new Error("must reuse existing key"); });
  assert.equal(unchanged.key, record.key, "existing key is reused");
  assert.equal(JSON.stringify([...values.values()]).includes("Synthetic visitor"), false);
  assert.equal(JSON.stringify([...values.values()]).includes("+70000000000"), false);
  assert.equal(JSON.stringify([...values.values()]).includes("RAL 3005"), false);
  assert.throws(() => savePendingIntake({ getItem: () => null, setItem() {}, removeItem() {} }, () => "short-key"), /invalid_generated_intake_key/);
  assert.equal(readPendingIntake({ getItem: () => { throw new Error("storage disabled"); }, setItem() {}, removeItem() {} }).kind, "invalid");
  clearPendingIntake(storage);
  assert.equal(readPendingIntake(storage).kind, "none");
});

test("legacy pending snapshot is reduced to key metadata and its PII body is removed", () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
  values.set("listvennitsa-pending-intake-snapshot-v1", JSON.stringify({
    version: 1, key: "synthetic-old-key-0001", createdAt: 1_795_600_000_000,
    body: JSON.stringify({ contact: { name: "Private Synthetic Name", phone: "+79990000000" } }),
    cart: [syntheticCartLine()], draft: requestDraft(),
  }));
  const pending = readPendingIntake(storage);
  assert.equal(pending.kind, "pending");
  assert.equal(pending.record.legacy, true);
  assert.equal(values.has("listvennitsa-pending-intake-snapshot-v1"), false);
  const saved = [...values.values()].join(" ");
  assert.doesNotMatch(saved, /Private Synthetic Name|\+79990000000|syntheticCartLine|RAL 3005/);
});

test("accepted POST with lost response is recovered by GET without another POST or contact body", async () => {
  configure();
  const globals = globalThis;
  globals.__listSiteSyntheticIntakes?.clear();
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
  const draft = requestDraft();
  const pending = savePendingIntake(storage, () => "abcdef0123456789abcdef0123456789");
  const posts = [];
  const gets = [];
  let acceptedReceiptId;
  globalThis.fetch = async (_url, init) => {
    const key = new Headers(init.headers).get("idempotency-key");
    if (init.method === "GET") {
      gets.push({ key, body: init.body });
      const recovered = syntheticSiteIntakeReceipt(key);
      return jsonResponse({ ok: true, ...recovered.body.receipt }, recovered.status);
    }
    posts.push({ body: String(init.body), key });
    const accepted = syntheticSiteIntake(JSON.parse(String(init.body)), key);
    acceptedReceiptId = accepted.body.receipt.receipt_id;
    throw new TypeError("response lost after accepted intake");
  };
  await assert.rejects(submitPublicSiteIntake(draft, pending.key), (error) => error instanceof PublicSiteApiError && error.code === "upstream_unavailable");
  const recovered = await recoverPublicSiteIntakeReceipt(pending.key);
  assert.equal(recovered.receipt_recovered, true);
  assert.equal(recovered.receipt_id, acceptedReceiptId);
  assert.equal(posts.length, 1, "receipt recovery does not send a second POST");
  assert.deepEqual(gets, [{ key: pending.key, body: undefined }]);
  assert.equal(globals.__listSiteSyntheticIntakes.size, 1);
  clearPendingIntake(storage);
  globals.__listSiteSyntheticIntakes.clear();
});

test("unknown receipt returns not-found without writes; altered same-key POST cannot duplicate", async () => {
  configure();
  const globals = globalThis;
  globals.__listSiteSyntheticIntakes?.clear();
  globalThis.fetch = async () => jsonResponse({ error: "intake_receipt_not_found" }, 404);
  const unknown = await recoverPublicSiteIntakeReceipt("abcdefabcdefabcdefabcdefabcdefab");
  assert.equal(unknown, null);
  const draft = requestDraft();
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
  const pending = savePendingIntake(storage,
    () => "abcdefabcdefabcdefabcdefabcdefab");
  let normalizedBody;
  globalThis.fetch = async (_url, init) => {
    normalizedBody = JSON.parse(String(init.body));
    const accepted = syntheticSiteIntake(normalizedBody, new Headers(init.headers).get("idempotency-key"));
    return jsonResponse({ ok: true, ...accepted.body.receipt }, accepted.status);
  };
  const first = await submitPublicSiteIntake(draft, pending.key);
  const modified = { ...normalizedBody, display_name: "Different synthetic visitor" };
  const conflict = syntheticSiteIntake(modified, pending.key);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error, "idempotency_payload_conflict");
  globalThis.fetch = async () => jsonResponse(conflict.body, conflict.status);
  await assert.rejects(submitPublicSiteIntake(draft, pending.key), (error) => error instanceof PublicSiteApiError && error.code === "idempotency_payload_conflict");
  const restored = readPendingIntake(storage);
  assert.equal(pending.key, "abcdefabcdefabcdefabcdefabcdefab");
  assert.equal(globals.__listSiteSyntheticIntakes.size, 1, "conflict did not create a second intake");
  assert.equal(first.receipt_id, [...globals.__listSiteSyntheticIntakes.values()][0].receipt.receipt_id);
  assert.equal(restored.kind, "pending");
  assert.equal(restored.record.key, pending.key, "conflict preserves the original recovery key");
  globals.__listSiteSyntheticIntakes.clear();
});

test("reload recovery 404 lets the visitor re-enter details and submit with the same key", async () => {
  configure();
  const globals = globalThis;
  globals.__listSiteSyntheticIntakes?.clear();
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
  const original = savePendingIntake(storage, () => "13579bdf2468ace013579bdf2468ace0");
  const restored = readPendingIntake(storage);
  assert.equal(restored.kind, "pending");
  assert.equal(Object.keys(restored.record).sort().join(","), "createdAt,key,legacy,version");
  assert.equal(JSON.stringify([...values.values()]).includes("Synthetic visitor"), false);

  let getLookups = 0;
  let posts = 0;
  let postedKey;
  let postedBody;
  globalThis.fetch = async (_url, init) => {
    const key = new Headers(init.headers).get("idempotency-key");
    if (init.method === "GET") {
      getLookups += 1;
      assert.equal(key, original.key, "receipt lookup uses the original pending key");
      const missing = syntheticSiteIntakeReceipt(key);
      return jsonResponse(missing.body, missing.status);
    }
    posts += 1;
    postedKey = key;
    assert.ok(typeof init.body === "string" && init.body.length > 0, "manual re-entry produces a non-empty request body");
    postedBody = JSON.parse(String(init.body));
    const saved = syntheticSiteIntake(postedBody, key);
    return jsonResponse({ ok: true, ...saved.body.receipt }, saved.status);
  };
  assert.equal(await recoverPublicSiteIntakeReceipt(restored.record.key), null);
  const reenteredDraft = buildSiteIntakeDraft(
    [syntheticCartLine({ unit: "пог. м", quantity: 10, roundedQuantity: 12 })],
    "stale",
    new Map(),
    new Map([[syntheticProduct.sku, syntheticProduct]]),
    { name: "Visitor re-entered after reload", phone: "+70000000001" },
    "privacy-v1",
  );
  assert.ok(reenteredDraft, "form re-entry rebuilds a non-empty request from the saved cart");
  assert.equal(reenteredDraft.purpose, "product_verification_request");
  assert.equal(reenteredDraft.items[0].quantity, 10);
  assert.equal(reenteredDraft.items[0].unit, "пог. м");
  const receiptResult = await submitPublicSiteIntake(reenteredDraft, restored.record.key);
  assert.equal(receiptResult.order_intake_created, true);
  assert.equal(getLookups, 1, "retry checks for an accepted receipt before POST");
  assert.equal(posts, 1);
  assert.equal(postedKey, original.key, "manual retry retains the exact recovery key");
  assert.equal(postedBody.display_name, "Visitor re-entered after reload");
  assert.equal(postedBody.lines[0].quantity, "10");
  assert.equal(postedBody.lines[0].unit, "пог. м", "verification request preserves the visitor's original unit label");
  assert.equal(globals.__listSiteSyntheticIntakes.values().next().value.fingerprint.includes("product_verification_request"), true);
  assert.equal(globals.__listSiteSyntheticIntakes.size, 1);
  assert.equal(JSON.stringify([...values.values()]).includes("Visitor re-entered"), false);
  globals.__listSiteSyntheticIntakes.clear();
});

test("preserves an idempotency conflict without leaking upstream response text", async () => {
  configure();
  globalThis.fetch = async () => jsonResponse({ error: "idempotency_payload_conflict", detail: "private backend text" }, 409);
  await assert.rejects(
    submitPublicSiteIntake(requestDraft(), "synthetic-key-conflict-01"),
    (error) => error instanceof PublicSiteApiError && error.code === "idempotency_payload_conflict" && error.status === 409,
  );
});

test("contact-only intake is supported and same-origin is enforced", async () => {
  configure();
  let sent;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init.body));
    return jsonResponse(receipt());
  };
  await submitPublicSiteIntake({
    purpose: "contact_request",
    contact: { name: "Synthetic visitor", email: "visitor@example.test" },
    consent: { accepted: true, version: "privacy-v1" },
    message: "Please call me",
    items: [],
  }, "synthetic-key-contact-01");
  assert.equal(sent.purpose, "contact_request");
  assert.deepEqual(sent.lines, []);
  assert.equal(sent.message, "Please call me");
  assert.throws(
    () => assertSiteOrigin(new Request("https://list.complexmedia.ru/api/site/intake", { headers: { origin: "https://other.example.test" } })),
    (error) => error instanceof PublicSiteApiError && error.code === "origin_not_allowed",
  );
});

test("synthetic preview is development-only and replays mock receipts without writes", () => {
  const globals = globalThis;
  globals.__listSiteSyntheticIntakes?.clear();
  process.env.LIST_SITE_SYNTHETIC_FIXTURE = "true";
  process.env.NODE_ENV = "production";
  for (const route of syntheticRoutes) {
    const guardAt = route.indexOf(syntheticGuard);
    const fixtureAt = route.indexOf("await import(");
    assert.ok(guardAt >= 0 && fixtureAt > guardAt, "synthetic fixture import is behind the explicit development-only guard");
  }
  process.env.NODE_ENV = "development";
  process.env.LIST_SITE_SYNTHETIC_FEED_STATE = "stale";
  assert.equal(syntheticSitePreview().catalog.items.length, 0, "stale fixture contains no numeric rows");
  delete process.env.LIST_SITE_SYNTHETIC_FEED_STATE;
  const fixture = syntheticSitePreview();
  assert.equal(fixture.mode, "synthetic");
  assert.equal(fixture.catalog.items[0].quantity.available, "0.37");
  assert.equal(fixture.catalog.items[0].price.amount_rub, "123456.78");

  const body = { purpose: "product_request", items: [{ sku: "41KM-0015", quantity_input: { mode: "base_unit", quantity: 1, unit: "м2" } }] };
  const first = syntheticSiteIntake(body, "synthetic-intake-key-0001");
  assert.equal(first.status, 200);
  assert.equal(first.body.mode, "synthetic");
  const firstReceipt = first.body.receipt;
  assert.equal(firstReceipt.order_intake_created, true);
  assert.equal(firstReceipt.shortage, true);
  assert.equal(firstReceipt.order_created, false);
  assert.equal(firstReceipt.reservation_created, false);
  const replay = syntheticSiteIntake(body, "synthetic-intake-key-0001");
  assert.equal(replay.body.receipt.receipt_id, firstReceipt.receipt_id);
  assert.equal(replay.body.receipt.replayed, true);
  assert.equal(syntheticSiteIntake({ ...body, items: [] }, "synthetic-intake-key-0001").status, 409);

  const linear = syntheticSiteIntake({ items: [{ sku: "41KM-0015", quantity_input: { mode: "manager_verification", quantity: 2, unit: "linear_m" } }] }, "synthetic-intake-key-0002");
  assert.equal(linear.body.receipt.shortage, null);
  assert.equal(linear.body.receipt.verification_required, true);

  const verification = syntheticSiteIntake({ purpose: "product_verification_request", items: [{ site_sku: "SITE-UNKNOWN-1", quantity: "2", unit: "м²" }] }, "synthetic-intake-key-0003");
  assert.equal(verification.body.receipt.shortage, null);
  assert.equal(verification.body.receipt.verification_required, true);
  const recovered = syntheticSiteIntakeReceipt("synthetic-intake-key-0003");
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.receipt.receipt_recovered, true);
  assert.equal(recovered.body.receipt.replayed, true);
  assert.equal(syntheticSiteIntakeReceipt("synthetic-intake-key-missing").status, 404);
  globals.__listSiteSyntheticIntakes?.clear();
});

test("cart notice does not claim CRM intake in synthetic or unconfigured mode", () => {
  const layoutStyles = readFileSync(new URL("../source/styles.css", import.meta.url), "utf8");
  const headerSource = readFileSync(new URL("../source/app/site-interactions.tsx", import.meta.url), "utf8");
  assert.match(headerSource, /className="menu-toggle"/);
  assert.match(layoutStyles, /@media \(max-width: 410px\) \{[\s\S]*?\.menu-toggle \{[^}]*right: 0/);
  assert.doesNotMatch(cartSource, /Отправка создаёт CRM-заявку/);
  assert.doesNotMatch(cartSource, /Менеджер проверит позиции после получения заявки/);
  assert.match(cartSource, /sessionStorage хранится только случайный ключ/);
  assert.match(cartSource, /fetch\("\/api\/site\/intake\/receipt"/);
  assert.match(cartSource, /await lookupReceipt\(pendingRecord\.key\)/);
  assert.match(cartSource, /if \(!body\) \{[\s\S]*?buildSiteIntakeDraft/);
  assert.match(cartSource, /if \(retrying\) \{\s*const recovered = await lookupReceipt\(pendingRecord\.key\)/);
  assert.match(cartSource, /pending\.record\.key/);
  assert.match(checkoutSource, /purpose: "product_verification_request"/);
  assert.match(cartSource, /с тем же ключом/);
  assert.match(cartSource, /до получения квитанции отправка не считается подтверждённой/i);
  assert.doesNotMatch(cartSource, /тело запроса и контактные данные временно хранятся в sessionStorage/i);
  const privacySource = readFileSync(new URL("../source/app/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacySource, /sessionStorage браузера/);
  assert.match(privacySource, /имя, контакты, комментарий и тело отправки в pending-хранилище браузера не записываются/);
  const catalogSource = readFileSync(new URL("../source/app/catalog/catalog-browser.tsx", import.meta.url), "utf8");
  assert.match(catalogSource, /showLiveData = Boolean\(feedItem && feedVariantMatches && selectedBaseUnit && \(!isTimber \|\| measurement === "area"\)\)/);
  assert.match(cartSource, /matchesPublishedVariant\(item, product\)/);
  assert.match(cartSource, /cartQuantityControls/);
  assert.match(cartSource, /aria-label=\{`Удалить \$\{title\} из корзины`\}/);
  assert.match(cartSource, /value\.order_intake_created === true/);
  assert.match(checkoutSource, /hasUnresolvedCartLines\(cart\.length, checkout\)/);
  assert.match(cartSource, /clearPendingIntake\(window\.sessionStorage\)/);
  assert.match(cartSource, /title = line\.title\.trim\(\) \|\| product\?\.title \|\| line\.sku/);
});
