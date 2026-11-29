import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const verification = path.join(root, "verification");
const nodeTests = [
  "site-retail-validation.test.mjs",
  "site-runtime-env.test.mjs",
  "site-r24-platform-pins.test.mjs",
  "site-r25-host-allowlist.test.mjs",
  "site-r23-catalog-filter.test.mjs",
  "site-r26-mobile-cart-layout.test.mjs",
  "site-r27-merge.test.mjs",
];
const nodeArgs = [
  "--experimental-strip-types",
  "--import=./verification/register-test-loader.mjs",
  "--test",
  ...nodeTests.map((name) => `verification/${name}`),
];
const pythonArgs = ["-m", "unittest", "-v", "verification.test_runtime_env_guard"];

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", PYTHONDONTWRITEBYTECODE: "1" },
    maxBuffer: 16 * 1024 * 1024,
    timeout: 180_000,
  });
  return {
    command: [command, ...args],
    status: result.status,
    signal: result.signal,
    error: result.error?.message ?? null,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

const node = run(process.execPath, nodeArgs);
const python = run(process.env.PYTHON ?? "python", pythonArgs);
const nodeOutput = `${node.stdout}${node.stderr}`;
const pythonOutput = `${python.stdout}${python.stderr}`;
const nodeTestsMatch = nodeOutput.match(/^# tests\s+(\d+)\s*$/mu);
const nodePassMatch = nodeOutput.match(/^# pass\s+(\d+)\s*$/mu);
const nodeFailMatch = nodeOutput.match(/^# fail\s+(\d+)\s*$/mu);
const pythonRanMatch = pythonOutput.match(/^Ran (\d+) tests? /mu);
const pythonFailedMatch = pythonOutput.match(/^FAILED \(failures=(\d+)(?:, errors=(\d+))?\)/mu);
const pythonOk = /^OK(?: \(.*\))?$/mu.test(pythonOutput);

const result = {
  candidate: "site-public-api-adapter-r27-after-logo-r6",
  network_access_requested: false,
  node: {
    exit_code: node.status,
    tests: Number(nodeTestsMatch?.[1] ?? 0),
    passed: Number(nodePassMatch?.[1] ?? 0),
    failed: Number(nodeFailMatch?.[1] ?? 0),
    output_sha256: null,
    error: node.error,
  },
  python: {
    exit_code: python.status,
    tests: Number(pythonRanMatch?.[1] ?? 0),
    failed: pythonFailedMatch ? Number(pythonFailedMatch[1]) + Number(pythonFailedMatch[2] ?? 0) : 0,
    passed: pythonOk ? Number(pythonRanMatch?.[1] ?? 0) : 0,
    output_sha256: null,
    error: python.error,
  },
};

const combinedOutput = [
  "=== NODE SYNTHETIC TESTS ===",
  nodeOutput,
  "=== PYTHON RUNTIME GUARD TESTS ===",
  pythonOutput,
].join("\n");
writeFileSync(path.join(verification, "R27_SYNTHETIC_TAP.txt"), combinedOutput, "utf8");
const { createHash } = await import("node:crypto");
result.node.output_sha256 = createHash("sha256").update(nodeOutput).digest("hex");
result.python.output_sha256 = createHash("sha256").update(pythonOutput).digest("hex");
result.tap_sha256 = createHash("sha256").update(combinedOutput).digest("hex");
result.overall = node.status === 0 && python.status === 0 && result.node.tests > 0 && result.python.tests > 0 ? "PASS" : "FAIL";
writeFileSync(path.join(verification, "R27_SYNTHETIC_RESULT.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (result.overall !== "PASS") process.exitCode = 1;
