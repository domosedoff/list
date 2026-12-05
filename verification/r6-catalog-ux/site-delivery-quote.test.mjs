import assert from "node:assert/strict";
import test from "node:test";
import { deliveryPriceKopecks, getSiteDeliveryQuote } from "../../lib/site-delivery-quote.ts";

const address = "Примерный город, Тестовая улица, 123";
const env = {
  LIST_SITE_DELIVERY_QUOTE_ENABLED: "true",
  LIST_SITE_YANDEX_GEOCODER_KEY: "mock_geocoder_key",
  LIST_SITE_YANDEX_ROUTING_KEY: "mock_routing_key",
  LIST_SITE_DELIVERY_DISPATCH_LAT: "55.1234",
  LIST_SITE_DELIVERY_DISPATCH_LON: "37.5678",
};
const unavailable = { ok: false, reason: "delivery_quote_unavailable" };
const exactRequired = { ok: false, reason: "exact_address_required" };
const geo = (precision = "exact", country = "RU", pos = "37.891 55.678") => ({
  GeoObject: { metaDataProperty: { GeocoderMetaData: { kind: "house", precision, Address: { country_code: country } } }, Point: { pos } },
});
const geocoder = (featureMember = [geo()], meta = {}) => Response.json({
  response: { GeoObjectCollection: { featureMember, metaDataProperty: { GeocoderResponseMetaData: meta } } },
});
const router = (lengths = [9000.3, 1200.3], status = "OK", mode = "driving") => Response.json({
  route: { legs: [{ status, steps: lengths.map((length) => ({ length, mode })) }] },
});

function enable(t) {
  const old = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("tariff is exact integer kopecks with 3,000 RUB minimum and 300 RUB/km", () => {
  assert.equal(deliveryPriceKopecks(0), 300000);
  assert.equal(deliveryPriceKopecks(9999), 300000);
  assert.equal(deliveryPriceKopecks(10000), 300000);
  assert.equal(deliveryPriceKopecks(10001), 300030);
  assert.equal(deliveryPriceKopecks(100000), 3000000);
  for (const invalid of [-1, 1.5, NaN, Infinity, "1200", 25_000_001]) assert.equal(deliveryPriceKopecks(invalid), null);
});

test("default off and incomplete credentials or coordinates cannot call providers", async (t) => {
  enable(t);
  let calls = 0;
  const fetcher = async () => { calls++; throw new Error("no"); };
  for (const [key, value] of [
    ["LIST_SITE_DELIVERY_QUOTE_ENABLED", ""],
    ["LIST_SITE_YANDEX_ROUTING_KEY", ""],
    ["LIST_SITE_DELIVERY_DISPATCH_LAT", "91"],
    ["LIST_SITE_DELIVERY_DISPATCH_LON", " "],
  ]) {
    process.env[key] = value;
    assert.deepEqual(await getSiteDeliveryQuote(address, fetcher), unavailable);
    process.env[key] = env[key];
  }
  assert.equal(calls, 0);
});

test("one-way road distance sums fractional meters before rounding; payload does not leak endpoints, keys or addresses", async (t) => {
  enable(t);
  let calls = 0;
  const quote = await getSiteDeliveryQuote(address, async (url, options) => {
    calls++;
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal instanceof AbortSignal);
    if (calls === 1) {
      assert.equal(url.origin + url.pathname, "https://geocode-maps.yandex.ru/v1/");
      assert.equal(url.searchParams.get("geocode"), address);
      assert.equal(url.searchParams.get("apikey"), env.LIST_SITE_YANDEX_GEOCODER_KEY);
      return geocoder();
    }
    assert.equal(url.origin + url.pathname, "https://api.routing.yandex.net/v2/route");
    assert.equal(url.searchParams.get("waypoints"), "55.1234,37.5678|55.678,37.891");
    assert.equal(url.searchParams.has("results"), false);
    assert.equal(url.searchParams.get("apikey"), env.LIST_SITE_YANDEX_ROUTING_KEY);
    assert.equal(url.searchParams.get("mode"), "driving");
    assert.equal(url.searchParams.get("traffic"), "disabled");
    assert.equal(url.searchParams.get("geocode"), null);
    return router();
  });
  assert.equal(calls, 2);
  assert.deepEqual(quote, { ok: true, distanceMeters: 10201, amountKopecks: 306030, currency: "RUB" });
});

test("incomplete input or ambiguous, approximate, corrected or out-of-country geocode yields no route", async (t) => {
  enable(t);
  let calls = 0;
  for (const input of ["Москва", 123, "55.4,37.3", "a".repeat(257), "Москва\n123"]) {
    assert.deepEqual(await getSiteDeliveryQuote(input, async () => { calls++; return geocoder(); }), exactRequired);
  }
  assert.equal(calls, 0);
  for (const payload of [[], [geo("street")], [geo(), geo()], [geo("exact", "BY")]]) {
    let sent = 0;
    assert.deepEqual(await getSiteDeliveryQuote(address, async () => { sent++; return geocoder(payload); }), exactRequired);
    assert.equal(sent, 1);
  }
  assert.deepEqual(await getSiteDeliveryQuote(address, async () => geocoder([geo()], { suggest: "different" })), exactRequired);
});

test("provider errors, oversized responses and impossible road distance fail closed", async (t) => {
  enable(t);
  for (const fail of [
    () => { throw new Error("mock_routing_key private address"); },
    () => new Response(null, { status: 429 }),
    () => new Response(null, { status: 503 }),
    () => new Response(null, { status: 302 }),
    () => new Response("invalid", { headers: { "content-type": "application/json" } }),
    () => new Response(" ".repeat(2 * 1024 * 1024 + 1), { headers: { "content-type": "application/json" } }),
    () => router([100], "FAIL"), () => router([-50]), () => router(["123"]), () => router([8], "OK", "walking"),
    () => router([26_000_000]),
  ]) {
    let calls = 0;
    assert.deepEqual(await getSiteDeliveryQuote(address, async () => ++calls === 1 ? geocoder() : fail()), unavailable);
  }
  assert.deepEqual(await getSiteDeliveryQuote(address, async () => geocoder([geo("exact", "RU", "500 120")])), unavailable);
});
