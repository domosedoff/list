import test from "node:test";
import assert from "node:assert/strict";
import { calculateLinePricing } from "../lib/site-line-pricing.ts";
import { goodsConfig } from "../lib/yandex-feed-config.mjs";
import { renderYandexGoods } from "../lib/yandex-goods.mjs";
import { checkStockBatches } from "../lib/yandex-stock-batches.mjs";

const timber = { kind: "timber", dimensions: "20 × 100 мм", lengthM: 3 };
const priced = (unit, amount = 19000) => ({ price: { amount_kopecks: amount, basis_unit: unit, currency: "RUB" } });

test("area pricing uses the requested quantity and never a board estimate", () => {
  assert.deepEqual(calculateLinePricing(priced("м2"), timber, "м²", 0.59),
    { unitKopecks: 19000, lineKopecks: 11210, unit: "м²", basisQuantity: 0.59 });
  assert.equal(calculateLinePricing(priced("м2"), timber, "пог. м", 3), null);
  assert.equal(calculateLinePricing(priced("пог. м"), timber, "м²", 3), null);
});

test("indivisible hardware rejects fractional quantities and mismatched units", () => {
  const hardware = { kind: "hardware", dimensions: null, lengthM: null };
  assert.equal(calculateLinePricing(priced("шт"), hardware, "шт", 1.5), null);
  assert.equal(calculateLinePricing(priced("шт"), hardware, "уп", 1), null);
  assert.equal(calculateLinePricing(priced("шт"), hardware, "шт", 2).lineKopecks, 38000);
});

test("cart survives reload without storing prices, contact data or unknown properties", async (t) => {
  const data = new Map();
  globalThis.window = { sessionStorage: {
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
  } };
  t.after(() => { delete globalThis.window; });
  const store = await import("../app/catalog/cart-storage.ts?first");
  const line = { id: "one", sku: "SKU-1", title: "Доска", dimensions: "20 × 100 мм", length: "3 м",
    lengthM: 3, grade: "A", quantity: 0.59, unit: "м²", boards: 2, roundedQuantity: 0.6, finishes: [], color: "" };
  assert.equal(store.saveCart([{ ...line, phone: "private", price: 123 }]), true);
  const serialized = [...data.values()][0];
  assert.doesNotMatch(serialized, /phone|private|price/u);
  const restored = await import("../app/catalog/cart-storage.ts?reloaded");
  assert.deepEqual(restored.readCart(), [line]);
  assert.equal(restored.saveCart(Array.from({ length: 101 }, (_, i) => ({ ...line, id: String(i) }))), false);
  assert.deepEqual(restored.readCart(), [line]);
  assert.equal(restored.saveCart([]), true);
  assert.equal(data.size, 0);
});

test("invalid stored carts are rejected as a whole and storage failures keep the cart usable", async (t) => {
  globalThis.window = { sessionStorage: { getItem: () => '{"version":2,"lines":[{}]}',
    setItem: () => { throw Error("blocked"); }, removeItem: () => {} } };
  t.after(() => { delete globalThis.window; });
  const store = await import("../app/catalog/cart-storage.ts?invalid");
  assert.deepEqual(store.readCart(), []);
  const line = { id: "one", sku: "SKU-1", title: "Крепёж", dimensions: "", length: "", grade: "",
    quantity: 1, unit: "шт", boards: null, roundedQuantity: 1, finishes: [], color: "" };
  assert.equal(store.saveCart([line]), true);
  assert.equal(store.readCart()[0].sku, "SKU-1");
});

test("Yandex export has an independent opt-in and still requires private stock validation", () => {
  const env = { LIST_YML_ENABLED: "true", LIST_SITE_RETAIL_FEED_ENABLED: "true",
    LIST_SITE_STOCK_VALIDATION_ENABLED: "true", LIST_SITE_STOCK_VALIDATION_TOKEN: Buffer.alloc(32).toString("base64url"),
    LIST_YML_SHOP: "Shop", LIST_YML_COMPANY: "Company", LIST_YML_UNIT_SKUS: "SKU-1" };
  assert.equal(goodsConfig(env).approved.has("SKU-1"), true); // checkout is absent
  assert.equal(goodsConfig({ ...env, LIST_SITE_STOCK_VALIDATION_ENABLED: "false" }), null);
  assert.equal(goodsConfig({ ...env, LIST_SITE_STOCK_VALIDATION_TOKEN: "" }), null);
  assert.equal(goodsConfig({ ...env, LIST_YML_UNIT_SKUS: "SKU-1,SKU-1" }), null);
});

test("Yandex XML includes only fresh, exact, photographed and fulfillable offers", () => {
  const now = Date.now(), start = new Date(now - 1000).toISOString(), end = new Date(now + 1000).toISOString();
  const sku = "SKU-1", photo = "/api/site/content/01234567-89ab-cdef-0123-456789abcdef";
  const product = { sku, kind: "hardware", unit: "шт", title: "Крепёж & винт", description: "Описание <товара>",
    categoryId: 1, categoryName: "Крепёж", photo, exactPhoto: true };
  const catalog = { freshness: "fresh", as_of: start, valid_until: end, items: [{ sku, price: priced("шт").price }] };
  const stock = { ok: true, checked_at: start, valid_until: end, statusBySku: { [sku]: "fulfillable" } };
  const input = { origin: "https://list.complexmedia.ru", shop: "Shop", company: "Company", catalog, stock, products: [product], now };
  const xml = renderYandexGoods(input);
  assert.match(xml, /Крепёж &amp; винт/u);
  assert.match(xml, /Описание &lt;товара&gt;/u);
  assert.match(xml, /<price>190\.00<\/price>/u);
  assert.equal(renderYandexGoods({ ...input, now: now + 2000 }), null);
  assert.equal(renderYandexGoods({ ...input, products: [{ ...product, exactPhoto: false }] }), null);
  assert.equal(renderYandexGoods({ ...input, stock: { ...stock, statusBySku: { [sku]: "unavailable" } } }), null);
  assert.equal(renderYandexGoods({ ...input, products: [product, product] }), null);
});

test("Yandex timber uses the exact platform area unit and excludes linear prices", () => {
  const now = Date.now(), start = new Date(now - 1000).toISOString(), end = new Date(now + 1000).toISOString();
  const sku = "SKU-2", product = { sku, kind: "timber", unit: "м2", title: "Доска 20 × 100 мм, 3 м",
    description: "Точная доска", categoryId: 2, categoryName: "Доска", exactPhoto: true,
    photo: "/api/site/content/01234567-89ab-cdef-0123-456789abcdef" };
  const catalog = { freshness: "fresh", as_of: start, valid_until: end, items: [{ sku, price: priced("м2").price }] };
  const stock = { ok: true, checked_at: start, valid_until: end, statusBySku: { [sku]: "fulfillable" } };
  const input = { origin: "https://list.complexmedia.ru", shop: "Shop", company: "Company", catalog, stock, products: [product], now };
  assert.match(renderYandexGoods(input), /<param name="Единица продажи">м2<\/param>/u);
  assert.equal(renderYandexGoods({ ...input, products: [{ ...product, unit: "пог. м" }] }), null);
});

test("private validation is batched at 100 and uses the earliest expiry", async () => {
  const now = Date.now(), lines = Array.from({ length: 235 }, (_, i) => ({ sku: `SKU-${i}` }));
  const sizes = [];
  const result = await checkStockBatches(lines, async batch => {
    sizes.push(batch.length);
    return { ok: true, checked_at: new Date(now).toISOString(), valid_until: new Date(now + (4000 - sizes.length * 500)).toISOString(),
      statusBySku: Object.fromEntries(batch.map(({ sku }) => [sku, "fulfillable"])) };
  });
  assert.deepEqual(sizes, [100, 100, 35]);
  assert.equal(Date.parse(result.valid_until), now + 2500);
  assert.equal(Object.keys(result.statusBySku).length, 235);
  assert.equal(await checkStockBatches(lines, async () => ({ ok: true, checked_at: new Date(now).toISOString(),
    valid_until: new Date(now + 1000).toISOString(), statusBySku: {} })), null);
});
