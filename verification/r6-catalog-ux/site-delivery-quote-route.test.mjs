import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../../app/api/site/delivery/quote/route.ts";
import { deliveryQuoteOrigin } from "../../app/api/site/delivery/quote/config.ts";

const origin = "https://example.test";
const address = "Условный город, Примерная улица, 123";
const env = {
  LIST_SITE_ORIGIN: origin,
  LIST_SITE_DELIVERY_QUOTE_ENABLED: "true",
  LIST_SITE_YANDEX_GEOCODER_KEY: "mock_geocoder_key",
  LIST_SITE_YANDEX_ROUTING_KEY: "mock_routing_key",
  LIST_SITE_DELIVERY_DISPATCH_LAT: "55.621793",
  LIST_SITE_DELIVERY_DISPATCH_LON: "37.450244",
};
const request = (data = { address }, headers = {}, raw = false) =>
  new Request(`${origin}/api/site/delivery/quote`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body: raw ? data : JSON.stringify(data),
  });

test("only configured same-origin explicit quotes reach mocked providers; bounded and private", async (t) => {
  const old = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    if (url.hostname === "geocode-maps.yandex.ru") {
      if (url.searchParams.get("geocode").includes("Неопределённый")) {
        return Response.json({ response: { GeoObjectCollection: { featureMember: [] } } });
      }
      return Response.json({ response: { GeoObjectCollection: { featureMember: [
        { GeoObject: { metaDataProperty: { GeocoderMetaData: { kind: "house", precision: "exact", Address: { country_code: "RU" } } }, Point: { pos: "37.5 55.7" } } },
      ] } } });
    }
    if (url.hostname === "api.routing.yandex.net") {
      return Response.json({ route: { legs: [{ status: "OK", steps: [{ length: 12_500.4, mode: "driving" }] }] } });
    }
    assert.fail("external provider must be mocked");
  });

  process.env.LIST_SITE_DELIVERY_QUOTE_ENABLED = "false";
  assert.equal(deliveryQuoteOrigin(), null);
  assert.equal((await POST(request())).status, 503);
  process.env.LIST_SITE_DELIVERY_QUOTE_ENABLED = "true";
  for (const [key, value] of [
    ["LIST_SITE_YANDEX_ROUTING_KEY", ""], ["LIST_SITE_ORIGIN", "http://example.test"],
    ["LIST_SITE_ORIGIN", origin + "/"], ["LIST_SITE_DELIVERY_DISPATCH_LAT", "91"],
  ]) {
    process.env[key] = value;
    assert.equal(deliveryQuoteOrigin(), null);
    assert.equal((await POST(request())).status, 503);
    process.env[key] = env[key];
  }

  assert.equal(deliveryQuoteOrigin(), origin);
  assert.equal((await POST(request({ address }, { origin: "https://unrelated.test" }))).status, 403);
  assert.equal((await POST(request({ address }, { origin: "" }))).status, 403);
  assert.equal((await POST(request({ address }, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await POST(request({ address }, { "content-length": "99999" }))).status, 413);
  assert.equal((await POST(request(" ".repeat(2049) + JSON.stringify({ address }), { "content-length": "1" }, true))).status, 400);
  assert.equal((await POST(request({ address, name: "extra" }))).status, 400);
  assert.equal((await POST(request({ address: "55.4,37.3" }))).status, 400);
  assert.equal(calls.length, 0);

  let reply = await POST(request());
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get("cache-control"), "no-store");
  assert.deepEqual(await reply.json(), { distanceMeters: 12_500, amountKopecks: 375_000, currency: "RUB" });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].searchParams.get("waypoints"), "55.621793,37.450244|55.7,37.5");
  assert.equal(calls[1].searchParams.get("geocode"), null);

  reply = await POST(request({ address: "Неопределённый адрес 123" }));
  assert.equal(reply.status, 422);
  assert.deepEqual(await reply.json(), { error: "exact_address_required" });
  assert.equal(calls.length, 3);
  for (let i = 0; i < 6; i++) assert.equal((await POST(request())).status, 200);
  reply = await POST(request());
  const retrySeconds = Number(reply.headers.get("retry-after"));
  assert.equal(reply.status, 429);
  assert.ok(retrySeconds > 0 && retrySeconds <= 60);
  assert.equal(calls.length, 15);

  const clock = Date.now();
  t.mock.method(Date, "now", () => clock + 61_000);
  assert.equal((await POST(request())).status, 200);
  assert.equal(calls.length, 17);
});
