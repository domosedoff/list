import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const testFiles = [
  "verification/catalog-family-home-r1/site-catalog-family-home.test.mjs",
  "verification/r6-catalog-ux/site-r28-current-assortment-flow.test.mjs",
  "verification/r6-catalog-ux/site-r28-positive-cart-flow.test.mjs",
  "verification/r6-catalog-ux/site-retail-validation.test.mjs",
  "verification/r6-catalog-ux/site-runtime-env.test.mjs",
];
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

const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) process.stderr.write(`${result.error.message}\n`);
const evidenceRoot = path.join(root, "release-evidence/catalog-family-home-r1");
const outputPath = path.join(evidenceRoot, "LOCAL_TESTS.log");
writeFileSync(outputPath, output, { encoding: "utf8", flag: "w" });
const summary = {
  command: "node verification/catalog-family-home-r1/run-tests.mjs",
  node_version: process.version,
  exit_code: result.status ?? 1,
  output_log_path: "release-evidence/catalog-family-home-r1/LOCAL_TESTS.log",
  output_log_sha256: createHash("sha256").update(output, "utf8").digest("hex"),
  tests: Number(output.match(/ℹ tests (\d+)/u)?.[1] ?? 0),
  passed: Number(output.match(/ℹ pass (\d+)/u)?.[1] ?? 0),
  failed: Number(output.match(/ℹ fail (\d+)/u)?.[1] ?? 0),
  skipped: Number(output.match(/ℹ skipped (\d+)/u)?.[1] ?? 0),
};
writeFileSync(path.join(evidenceRoot, "LOCAL_TESTS.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", flag: "w" });
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
process.exitCode = result.status ?? 1;
