import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import { GET as getCatalog } from "../../app/api/site/catalog/route.ts";
import { POST as postStockValidation } from "../../app/api/site/stock-validation/route.ts";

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
  const allowed = new Set([...guard.matchAll(/^\s+"(LIST_[A-Z0-9_]+)",?$/gmu)].map((match) => match[1]));
  const additional = ["LIST_SITE_CONTENT_FEED_ENABLED", "LIST_SITE_CHECKOUT_ENABLED", "LIST_SITE_CONSENT_POLICY_VERSION",
    "LIST_YANDEX_GEOCODER_KEY", "LIST_YANDEX_ROUTER_KEY", "LIST_DELIVERY_SIGNING_KEY",
    "LIST_SITE_WAREHOUSE_ESTIMATE_ENABLED", "LIST_SITE_WAREHOUSE_ESTIMATE_TOKEN",
    "LIST_SITE_INTAKE_CONTRACT_ACK", "LIST_YML_GENERATED_IMAGE_APPROVALS",
    "LIST_YML_ENABLED", "LIST_YML_SHOP", "LIST_YML_COMPANY", "LIST_YML_UNIT_SKUS"];
  assert.deepEqual([...allowed].sort(), [...envKeys, ...additional].sort());
  assert.match(guard, /site_runtime_env=absent; integrations_disabled/u);
  assert.match(guard, /site_runtime_env=unsafe/u);
  assert.match(guard, /site_runtime_env=ready/u);
  assert.equal(guard.includes("print(content"), false);
  assert.equal(guard.includes("print(value"), false);
});

test("without runtime env, retail and stock-validation routes fail closed before fetch or body read", async () => {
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
  assert.equal(bodyReads, 0);
  assert.equal(upstreamCalls, 0);
});

test("private runtime variable names do not appear in client modules", () => {
  const clientFiles = [
    "app/catalog/catalog-browser.tsx",
    "app/cart/cart-contents.tsx",
    "app/site-catalog.ts",
    "lib/site-checkout.ts",
  ];
  for (const relative of clientFiles) {
    const text = readFileSync(path.join(source, relative), "utf8");
    for (const key of envKeys) assert.equal(text.includes(key), false, `${key} in ${relative}`);
    assert.equal(text.includes("Bearer "), false, `bearer in ${relative}`);
  }
});
