import assert from "node:assert/strict";
import test from "node:test";
import { getPublicSiteCatalog, PLATFORM_CONTRACT_ACK } from "../../lib/site-public-api.ts";

test("concurrent reads share one request, time is checked on receipt, and failed requests are never retained", async () => {
  const flags = {
    LIST_SITE_RETAIL_FEED_ENABLED: "true",
    LIST_SITE_API_CONTRACT_VERSION: PLATFORM_CONTRACT_ACK,
    LIST_SITE_MAX_FEED_AGE_SECONDS: "60",
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID: "A".repeat(32),
    LIST_SITE_ORIGIN: "https://list.complexmedia.ru",
  };
  const saved = Object.keys(flags).map(key => [key, process.env[key]]);
  Object.assign(process.env, flags);
  const fetch = globalThis.fetch;
  const nowOriginal = Date.now;
  let now = Date.parse("2026-12-06T06:30:00.000Z"), calls = 0, deliver;
  Date.now = () => now;
  globalThis.fetch = (url, init) => {
    calls++;
    assert.equal(url.origin, "https://kb.complexmedia.ru");
    assert.equal(init.cache, "no-store");
    assert.equal(init.method, "GET");
    return new Promise(resolve => { deliver = resolve; });
  };
  const respond = (asOf, until) => Response.json({
    ok: true, as_of: new Date(asOf).toISOString(), valid_until: new Date(until).toISOString(), items: [],
  });
  try {
    const one = getPublicSiteCatalog();
    const two = getPublicSiteCatalog();
    assert.equal(calls, 1);
    now += 3200;
    deliver(respond(now - 100, now + 59800));
    assert.equal((await one).freshness, "fresh");
    assert.equal((await two).freshness, "fresh");

    const failure = getPublicSiteCatalog();
    assert.equal(calls, 2);
    deliver(new Response(null, { status: 503 }));
    await assert.rejects(failure, { code: "upstream_unavailable" });
    const stale = getPublicSiteCatalog();
    assert.equal(calls, 3);
    deliver(respond(now - 61000, now - 1000));
    assert.equal((await stale).freshness, "stale");
  } finally {
    globalThis.fetch = fetch;
    Date.now = nowOriginal;
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
