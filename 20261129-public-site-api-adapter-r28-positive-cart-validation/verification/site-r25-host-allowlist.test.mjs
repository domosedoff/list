import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PLATFORM_API_CONTRACT_SHA256,
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MAPPING_CONTRACT_SHA256,
  PLATFORM_RELEASE_MANIFEST_SHA256,
  getPublicSiteCatalog,
  handleSiteStockValidation,
} from "../source/lib/site-public-api.ts";

const ACK = `${PLATFORM_CONTRACT_VERSION}@${PLATFORM_RELEASE_MANIFEST_SHA256}@${PLATFORM_API_CONTRACT_SHA256}@${PLATFORM_MAPPING_CONTRACT_SHA256}`;
const ORIGIN = "https://list.example.test";
const PUBLIC_ID = "A".repeat(32);
const TOKEN = "A".repeat(43);
const BASE_ENV = {
  LIST_SITE_RETAIL_FEED_ENABLED: "true",
  LIST_SITE_STOCK_VALIDATION_ENABLED: "true",
  LIST_SITE_API_CONTRACT_VERSION: ACK,
  LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
  LIST_SITE_PUBLIC_ID: PUBLIC_ID,
  LIST_SITE_ORIGIN: ORIGIN,
  LIST_SITE_MAX_FEED_AGE_SECONDS: "60",
  LIST_SITE_STOCK_VALIDATION_TOKEN: TOKEN,
};

async function withEnv(overrides, action) {
  const prior = new Map();
  for (const [key, value] of Object.entries({ ...BASE_ENV, ...overrides })) {
    prior.set(key, process.env[key]);
    process.env[key] = value;
  }
  try {
    return await action();
  } finally {
    for (const [key, value] of prior) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function stockRequest() {
  return new Request("https://list.example.test/api/site/stock-validation", {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ lines: [{ sku: "SYNTH-1", dimensions: [], quantity: "1", unit: "шт" }] }),
  });
}

test("stock validator refuses non-platform origins before sending the bearer token", async () => {
  const hostileOrigins = [
    "https://attacker.example",
    "https://kb.complexmedia.ru.attacker.example",
    "https://kb.complexmedia.ru.evil",
    "https://kb.complexmedia.ru:444",
    "https://kb.complexmedia.ru@attacker.example",
    "http://kb.complexmedia.ru",
  ];

  for (const baseUrl of hostileOrigins) {
    let fetchCalled = false;
    await withEnv({ LIST_SITE_API_BASE_URL: baseUrl }, async () => {
      const response = await handleSiteStockValidation(stockRequest(), {
        allowRequest: () => true,
        fetcher: async () => {
          fetchCalled = true;
          throw new Error("unexpected fetch");
        },
      });
      assert.equal(response.status, 503, baseUrl);
      assert.deepEqual(await response.json(), { error: "validation_unavailable" }, baseUrl);
    });
    assert.equal(fetchCalled, false, `fetch must not run for ${baseUrl}`);
  }
});

test("public catalog also rejects an unreviewed API origin before fetch", async () => {
  let fetchCalled = false;
  const oldFetch = globalThis.fetch;
  try {
    await withEnv({
      LIST_SITE_STOCK_VALIDATION_ENABLED: "false",
      LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru.attacker.example",
    }, async () => {
      globalThis.fetch = async () => {
        fetchCalled = true;
        throw new Error("unexpected fetch");
      };
      await assert.rejects(getPublicSiteCatalog(), (error) => error?.code === "integration_not_configured");
    });
  } finally {
    globalThis.fetch = oldFetch;
  }
  assert.equal(fetchCalled, false);
});
