import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const qaRoot = path.resolve(root, "..", "listvennitsa-r6-qa-20261124");
const scratch = path.resolve(process.argv[2] ?? "");
assert.equal(scratch, path.join(qaRoot, ".local-catalog-family-home-r1-build"));
const nextBin = path.join(qaRoot, "node_modules/next/dist/bin/next");
const lockPath = path.join(scratch, "package-lock.json");
assert.ok(existsSync(nextBin), "approved local dependency tree is unavailable");
assert.equal(createHash("sha256").update(readFileSync(lockPath)).digest("hex"), "cfd82c5ec6a9428341f6365ae4b7e6ac508c5d5c88063030be345b7f2729b64e");

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("LIST_SITE_")));
env.NEXT_TELEMETRY_DISABLED = "1";
env.CI = "1";
const result = spawnSync(process.execPath, [nextBin, "build", scratch, "--webpack", "--debug"], {
  cwd: scratch,
  env,
  encoding: "utf8",
  maxBuffer: 8 * 1024 * 1024,
  timeout: 180_000,
});
const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
const outputPath = path.join(root, "release-evidence/catalog-family-home-r1/LOCAL_NEXT_BUILD.log");
writeFileSync(outputPath, output, { encoding: "utf8", flag: "w" });
console.log(JSON.stringify({
  exit_code: result.status ?? 1,
  command: `node ${nextBin} build ${scratch} --webpack --debug`,
  next_version: JSON.parse(readFileSync(path.join(qaRoot, "node_modules/next/package.json"), "utf8")).version,
  typescript_version: JSON.parse(readFileSync(path.join(qaRoot, "node_modules/typescript/package.json"), "utf8")).version,
  output_log_path: outputPath,
  output_log_sha256: createHash("sha256").update(output, "utf8").digest("hex"),
}, null, 2));
if (result.status !== 0) process.exitCode = result.status ?? 1;
