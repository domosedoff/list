import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import { GET as getCatalog } from "../../app/api/site/catalog/route.ts";
import { POST as postStockValidation } from "../../app/api/site/stock-validation/route.ts";

import { POST as postDeliveryQuote } from "../../app/api/site/delivery/quote/route.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = root;
const composePath = path.join(source, "deploy", "compose.yaml");
const servicePath = path.join(source, "deploy", "listvennitsa-site.service");
const guardPath = path.join(source, "deploy", "verify_runtime_env.py");
const envKeys = [
  "LIST_SITE_RETAIL_FEED_ENABLED",
  "LIST_SITE_STOCK_VALIDATION_ENABLED",
  "LIST_SITE_API_CONTRACT_VERSION",
  "LIST_SITE_API_BASE_URL",
  "LIST_SITE_PUBLIC_ID",
  "LIST_SITE_DELIVERY_QUOTE_ENABLED",
  "LIST_SITE_DELIVERY_DISPATCH_LAT",
  "LIST_SITE_DELIVERY_DISPATCH_LON",
  "LIST_SITE_YANDEX_GEOCODER_KEY",
  "LIST_SITE_YANDEX_ROUTING_KEY",
  "LIST_SITE_ORIGIN",
  "LIST_SITE_MAX_FEED_AGE_SECONDS",
  "LIST_SITE_STOCK_VALIDATION_TOKEN",
];
const savedEnv = new Map(envKeys.map((key) => [key, process.env[key]]));
const savedNodeEnv = process.env.NODE_ENV;
const savedFixture = process.env.LIST_SITE_SYNTHETIC_FIXTURE;
const originalFetch = globalThis.fetch;

afterEach(() => {
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = savedNodeEnv;
  if (savedFixture === undefined) delete process.env.LIST_SITE_SYNTHETIC_FIXTURE;
  else process.env.LIST_SITE_SYNTHETIC_FIXTURE = savedFixture;
  globalThis.fetch = originalFetch;
});

test("Compose and user service pass only the protected out-of-build runtime env file", () => {
  const compose = readFileSync(composePath, "utf8");
  const service = readFileSync(servicePath, "utf8");
  const guard = readFileSync(guardPath, "utf8");
  const runtimeEnv = "/home/leadbot/listvennitsa-site/shared/site-api.env";
  const buildContext = "/home/leadbot/listvennitsa-site/current";
  const relativeEnv = path.posix.relative(buildContext, runtimeEnv);

  assert.match(compose, /context:\s*\.\./u);
  assert.match(compose, /env_file:\s*\r?\n\s+- path: \/home\/leadbot\/listvennitsa-site\/shared\/site-api\.env\r?\n\s+required: false/u);
  assert.equal(relativeEnv.startsWith("../"), true);
  assert.equal(compose.includes("LIST_SITE_STOCK_VALIDATION_TOKEN:"), false);
  assert.equal(compose.includes("LIST_SITE_API_BASE_URL:"), false);
  assert.equal(existsSync(path.join(source, "deploy", "site-api.env")), false);

  const guardCheck = "ExecStartPre=/usr/bin/python3 /home/leadbot/listvennitsa-site/current/deploy/verify_runtime_env.py";
  const composeCheck = "ExecStartPre=/usr/bin/docker compose -p listvennitsa-site -f compose.yaml config --quiet";
  assert.ok(service.indexOf(guardCheck) >= 0);
  assert.ok(service.indexOf(guardCheck) < service.indexOf(composeCheck));
  assert.match(guard, /EXPECTED_UID = 1001/u);
  assert.match(guard, /EXPECTED_GID = 1001/u);
  assert.match(guard, /PRIVATE_DIRECTORY_MODE = 0o700/u);
  assert.match(guard, /PRIVATE_FILE_MODE = 0o600/u);
  assert.match(guard, /O_NOFOLLOW/u);
});

test("runtime guard limits names and never prints runtime env values", () => {
  const guard = readFileSync(guardPath, "utf8");
  const allowed = new Set([...guard.matchAll(/^\s+"(LIST_SITE_[A-Z0-9_]+)",?$/gmu)].map((match) => match[1]));
  assert.deepEqual([...allowed].sort(), [...envKeys].sort());
  assert.match(guard, /site_runtime_env=absent; integrations_disabled/u);
  assert.match(guard, /site_runtime_env=unsafe/u);
  assert.match(guard, /site_runtime_env=ready/u);
  assert.equal(guard.includes("print(content"), false);
  assert.equal(guard.includes("print(value"), false);
});

test("runtime guard accepts disabled delivery and requires complete valid delivery config to enable", () => {
  const config = {
    LIST_SITE_DELIVERY_QUOTE_ENABLED: "true",
    LIST_SITE_DELIVERY_DISPATCH_LAT: "55.621793",
    LIST_SITE_DELIVERY_DISPATCH_LON: "37.450244",
    LIST_SITE_YANDEX_GEOCODER_KEY: "mock_geocoder_key",
    LIST_SITE_YANDEX_ROUTING_KEY: "mock_router_key",
    LIST_SITE_ORIGIN: "https://site.example.test",
  };
  const python = "import importlib.util, sys; spec=importlib.util.spec_from_file_location('guard', sys.argv[1]); mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); sys.exit(int(not mod._safe_environment_names(sys.stdin.buffer.read())))";
  const safe = (variables) => {
    const input = Object.entries(variables).map(([key, value]) => `${key}=${value}`).join("\n");
    const result = spawnSync("python3", ["-B", "-c", python, guardPath], { input, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "");
    return result.status === 0;
  };

  assert.equal(safe({}), true);
  assert.equal(safe({ LIST_SITE_DELIVERY_QUOTE_ENABLED: "false", LIST_SITE_YANDEX_GEOCODER_KEY: "" }), true);
  assert.equal(safe({ LIST_SITE_DELIVERY_QUOTE_ENABLED: "1" }), false);
  assert.equal(safe({ LIST_SITE_YANDEX_ROUTING_KEY: "short" }), false);
  assert.equal(safe(config), true);
  for (const key of Object.keys(config).filter((name) => name !== "LIST_SITE_DELIVERY_QUOTE_ENABLED")) {
    assert.equal(safe({ ...config, [key]: "" }), false, key);
  }
  for (const overrides of [
    { LIST_SITE_DELIVERY_DISPATCH_LAT: "90.1" }, { LIST_SITE_DELIVERY_DISPATCH_LON: "-181" },
    { LIST_SITE_DELIVERY_DISPATCH_LAT: "0", LIST_SITE_DELIVERY_DISPATCH_LON: "0" },
    { LIST_SITE_ORIGIN: "http://site.example.test" }, { LIST_SITE_ORIGIN: "https://site.example.test/path" },
    { LIST_SITE_ORIGIN: "https://site.example.test:443" }, { LIST_SITE_ORIGIN: "https://site.example.test:70000" },
  ]) assert.equal(safe({ ...config, ...overrides }), false, JSON.stringify(overrides));
});

test("without runtime env, retail, stock-validation and delivery routes fail closed before fetch or body read", async () => {
  for (const key of envKeys) delete process.env[key];
  process.env.NODE_ENV = "production";
  delete process.env.LIST_SITE_SYNTHETIC_FIXTURE;
  let upstreamCalls = 0;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    throw new Error("unexpected upstream call");
  };

  const catalog = await getCatalog();
  assert.equal(catalog.status, 503);
  assert.deepEqual(await catalog.json(), { error: "catalog_unavailable" });

  let bodyReads = 0;
  const validation = await postStockValidation({
    method: "POST",
    headers: new Headers({ origin: "https://list.example.test", "content-type": "application/json" }),
    body: { getReader() { bodyReads += 1; throw new Error("body must not be read"); } },
  });
  assert.equal(validation.status, 503);
  assert.deepEqual(await validation.json(), { error: "validation_unavailable" });
  const delivery = await postDeliveryQuote({
    method: "POST",
    headers: new Headers({ origin: "https://list.example.test", "content-type": "application/json" }),
    body: { getReader() { bodyReads += 1; throw new Error("body must not be read"); } },
  });
  assert.equal(delivery.status, 503);
  assert.deepEqual(await delivery.json(), { error: "delivery_quote_unavailable" });
  assert.equal(bodyReads, 0);
  assert.equal(upstreamCalls, 0);
});

test("private runtime variable names do not appear in client modules", () => {
  const clientFiles = [
    "app/catalog/catalog-browser.tsx",
    "app/cart/cart-contents.tsx",
    "app/cart/cart-delivery-quote.tsx",
    "app/site-catalog.ts",
    "lib/site-checkout.ts",
  ];
  for (const relative of clientFiles) {
    const text = readFileSync(path.join(source, relative), "utf8");
    for (const key of envKeys) assert.equal(text.includes(key), false, `${key} in ${relative}`);
    assert.equal(text.includes("Bearer "), false, `bearer in ${relative}`);
  }
});
