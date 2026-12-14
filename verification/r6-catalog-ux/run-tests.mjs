import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const defaultTestFiles = [
  "verification/r6-catalog-ux/site-catalog-ux.test.mjs",
  "verification/r6-catalog-ux/site-catalog-refresh.test.mjs",
  "verification/r6-catalog-ux/site-content.test.mjs",
  "verification/r6-catalog-ux/site-r4-live-family.test.mjs",
  "verification/r6-catalog-ux/site-r28-current-assortment-flow.test.mjs",
  "verification/r6-catalog-ux/site-r28-positive-cart-flow.test.mjs",
  "verification/r6-catalog-ux/site-retail-validation.test.mjs",
  "verification/r6-catalog-ux/site-runtime-env.test.mjs",
  "verification/r6-catalog-ux/site-warehouse-estimate.test.mjs",
  "verification/r6-catalog-ux/site-delivery-checkout.test.mjs",
];
const testFiles = process.argv.length > 2 ? process.argv.slice(2) : defaultTestFiles;
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("LIST_SITE_")));
env.PYTHONDONTWRITEBYTECODE = "1";
env.NEXT_TELEMETRY_DISABLED = "1";

const result = spawnSync(process.execPath, [
  "--experimental-strip-types",
  "--import=./verification/r6-catalog-ux/register-test-loader.mjs",
  "--test",
  "--test-reporter=spec",
  ...testFiles,
], { cwd: root, env, encoding: "utf8", maxBuffer: 8 * 1024 * 1024, timeout: 120_000 });

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) process.stderr.write(`${result.error.message}\n`);
process.exitCode = result.status ?? 1;
