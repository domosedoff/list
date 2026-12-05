import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const manifestPath = path.join(root, "release-evidence/catalog-family-home-r1/RELEASE_MANIFEST.json");
const manifestBytes = readFileSync(manifestPath);
const manifest = JSON.parse(manifestBytes.toString("utf8"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

assert.equal(manifest.candidate, "listvennitsa-catalog-family-home-r1");
assert.equal(manifest.deployment_allowed, false);
assert.equal(manifest.base.commit, "6ad880f752e4bcf9b5b95f7941685886af32c35a");
assert.equal(manifest.base.r6_release_manifest_sha256, "36599c0f8e65cdb07de3145eec711b6295fafff2b05e7b35261781316cad2568");
const baseManifest = readFileSync(path.join(root, "release-evidence/r6-catalog-ux-r1/RELEASE_MANIFEST.json"));
assert.equal(hash(baseManifest), manifest.base.r6_release_manifest_sha256);
assert.equal(manifest.source_payload.file_count, 76);

const payloadLines = [];
const payloadPaths = [];
for (const entry of manifest.source_payload.files) {
  const bytes = readFileSync(path.join(root, entry.path));
  assert.equal(bytes.length, entry.size_bytes, `payload size mismatch: ${entry.path}`);
  assert.equal(hash(bytes), entry.sha256, `payload hash mismatch: ${entry.path}`);
  payloadLines.push(`${entry.path}  ${entry.sha256}`);
  payloadPaths.push(entry.path);
}
assert.deepEqual(payloadPaths, [...payloadPaths].sort());
assert.equal(hash(Buffer.from(`${payloadLines.join("\n")}\n`)), manifest.source_payload.aggregate_sha256);

for (const entry of manifest.review_artifacts) {
  const bytes = readFileSync(path.join(root, entry.path));
  assert.equal(bytes.length, entry.size_bytes, `artifact size mismatch: ${entry.path}`);
  assert.equal(hash(bytes), entry.sha256, `artifact hash mismatch: ${entry.path}`);
}

const testResult = JSON.parse(readFileSync(path.join(root, "release-evidence/catalog-family-home-r1/LOCAL_TESTS.json"), "utf8"));
assert.equal(testResult.passed, 38);
assert.equal(testResult.failed, 0);
assert.equal(testResult.skipped, 0);
assert.equal(hash(readFileSync(path.join(root, testResult.output_log_path))), testResult.output_log_sha256);
const buildResult = JSON.parse(readFileSync(path.join(root, "release-evidence/catalog-family-home-r1/LOCAL_NEXT_BUILD.json"), "utf8"));
assert.equal(buildResult.exit_code, 0);
assert.equal(hash(readFileSync(path.join(root, buildResult.output_log_path))), buildResult.output_log_sha256);

const categoryCrosswalk = JSON.parse(readFileSync(path.join(root, "release-evidence/catalog-family-home-r1/CATEGORY_CROSSWALK.json"), "utf8"));
assert.equal(categoryCrosswalk.source_copy_decisions[0].source_value, "Листвинница");
assert.equal(categoryCrosswalk.source_copy_decisions[0].state, "unresolved");

console.log(JSON.stringify({
  result: "PASS",
  manifest_sha256: hash(manifestBytes),
  source_files: manifest.source_payload.file_count,
  source_aggregate_sha256: manifest.source_payload.aggregate_sha256,
  source_delta_files: manifest.source_delta.length,
  review_artifacts: manifest.review_artifacts.length,
  payload_and_artifact_mismatches: 0,
  deployment_allowed: manifest.deployment_allowed,
}, null, 2));
