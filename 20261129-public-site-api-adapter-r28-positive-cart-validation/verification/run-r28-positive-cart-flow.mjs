import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeArgs = [
  "--experimental-strip-types",
  "--import=./verification/register-test-loader.mjs",
  "--test",
  "verification/site-r28-positive-cart-flow.test.mjs",
];
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("LIST_SITE_")));
env.PYTHONDONTWRITEBYTECODE = "1";
env.NEXT_TELEMETRY_DISABLED = "1";
const run = spawnSync(process.execPath, nodeArgs, {
  cwd: root,
  encoding: "utf8",
  env,
  maxBuffer: 8 * 1024 * 1024,
  timeout: 60_000,
});
const output = `${run.stdout ?? ""}${run.stderr ?? ""}`;
const match = (pattern) => Number(output.match(pattern)?.[1] ?? 0);
const result = {
  candidate: "20261129-public-site-api-adapter-r28-positive-cart-validation",
  command: [process.execPath, ...nodeArgs],
  exit_code: run.status,
  signal: run.signal,
  error: run.error?.message ?? null,
  tests: match(/^# tests\s+(\d+)\s*$/mu),
  passed: match(/^# pass\s+(\d+)\s*$/mu),
  failed: match(/^# fail\s+(\d+)\s*$/mu),
  output_sha256: createHash("sha256").update(output).digest("hex"),
  tap_sha256: null,
  network_access_requested: false,
  actual_live_calls: false,
  production_changes: false,
  status: run.status === 0 && /^# tests\s+1\s*$/mu.test(output) && /^# pass\s+1\s*$/mu.test(output) && /^# fail\s+0\s*$/mu.test(output)
    ? "PASS"
    : "FAIL",
};
const tapPath = path.join(root, "verification/R28_FLOW_TAP.txt");
writeFileSync(tapPath, output, "utf8");
result.tap_sha256 = createHash("sha256").update(output).digest("hex");
writeFileSync(path.join(root, "verification/R28_FLOW_RESULT.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (result.status !== "PASS") process.exitCode = 1;
