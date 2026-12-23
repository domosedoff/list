import test from "node:test";
import assert from "node:assert/strict";
import { handleSiteStockValidation, PLATFORM_CONTRACT_ACK } from "../lib/site-public-api.ts";

const origin = "https://example.test";
const lines = [{ sku: "SKU-1", quantity: "0.59", unit: "м2", dimensions: [
  { key: "length", value: "3", unit: "m" }, { key: "thickness", value: "20", unit: "mm" },
  { key: "width", value: "100", unit: "mm" },
] }];
const request = (requestOrigin = origin) => new Request(origin + "/api/site/stock-validation", {
  method: "POST", headers: { origin: requestOrigin, "content-type": "application/json" }, body: JSON.stringify({ lines }),
});

test("stock BFF validates exact lines and only returns a neutral manager step", async (t) => {
  const vars = { LIST_SITE_STOCK_VALIDATION_ENABLED: "true", LIST_SITE_API_CONTRACT_VERSION: PLATFORM_CONTRACT_ACK,
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru", LIST_SITE_PUBLIC_ID: "A".repeat(32),
    LIST_SITE_ORIGIN: origin, LIST_SITE_STOCK_VALIDATION_TOKEN: Buffer.alloc(32, 7).toString("base64url") };
  const previous = Object.fromEntries(Object.keys(vars).map(k => [k, process.env[k]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  } });
  const now = Date.now();
  let calls = 0;
  const deps = { now: () => now, allowRequest: () => true, fetcher: async (url, init) => {
    calls++;
    assert.equal(new URL(url).pathname.endsWith("/stock-validation"), true);
    assert.deepEqual(JSON.parse(init.body).lines[0].quantity, "0.59");
    assert.equal(init.headers.authorization, "Bearer " + vars.LIST_SITE_STOCK_VALIDATION_TOKEN);
    return Response.json({ ok: true, checked_at: new Date(now).toISOString(), valid_until: new Date(now + 3000).toISOString(),
      results: [{ line_index: 0, status: "manager_confirmation_required" }] });
  } };
  const response = await handleSiteStockValidation(request(), deps);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, next_step: "manager_confirmation" });
  assert.equal(calls, 1);
  assert.equal((await handleSiteStockValidation(request("https://other.test"), deps)).status, 403);
  assert.equal(calls, 1);
  process.env.LIST_SITE_STOCK_VALIDATION_ENABLED = "false";
  assert.equal((await handleSiteStockValidation(request(), deps)).status, 503);
  assert.equal(calls, 1);
});
