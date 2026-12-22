import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "verification/catalog-family-home-r1/site-catalog-family-home.test.mjs",
  "verification/r6-catalog-ux/site-r28-current-assortment-flow.test.mjs",
  "verification/r6-catalog-ux/site-r28-positive-cart-flow.test.mjs",
  "verification/r6-catalog-ux/site-retail-validation.test.mjs",
  "verification/r6-catalog-ux/site-runtime-env.test.mjs",
  "verification/catalog-refresh-r1/site-snapshot-refresh.test.mjs",
];
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("LIST_SITE_")));
env.PYTHONDONTWRITEBYTECODE = "1";
env.NEXT_TELEMETRY_DISABLED = "1";
const result = spawnSync(process.execPath, [
  "--experimental-strip-types",
  "--import=./verification/r6-catalog-ux/register-test-loader.mjs",
  "--test",
  "--test-reporter=spec",
  ...files,
], { cwd: root, env, stdio: "inherit", timeout: 120_000 });
if (result.error) process.stderr.write(result.error.message + "\n");
process.exitCode = result.status ?? 1;
