import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const evidenceRoot = path.join(root, "release-evidence/catalog-family-home-r1");
const baseManifestPath = path.join(root, "release-evidence/r6-catalog-ux-r1/RELEASE_MANIFEST.json");
const baseManifestBytes = readFileSync(baseManifestPath);
const baseManifestSha = createHash("sha256").update(baseManifestBytes).digest("hex");
assert.equal(baseManifestSha, "36599c0f8e65cdb07de3145eec711b6295fafff2b05e7b35261781316cad2568");
const baseManifest = JSON.parse(baseManifestBytes.toString("utf8"));
assert.equal(baseManifest.base.commit, "27e023b86c5e836263b8f4296cdbd45cf086f17b");
assert.equal(baseManifest.source_payload.file_count, 76);

const expectedDelta = [
  "app/catalog/catalog-browser.tsx",
  "app/catalog/catalog-taxonomy.ts",
  "app/catalog/catalog.module.css",
  "app/catalog/page.tsx",
  "app/page.tsx",
  "styles.css",
].sort();
const payloadFiles = baseManifest.source_payload.files.map((baseFile) => {
  const absolutePath = path.join(root, baseFile.path);
  const bytes = readFileSync(absolutePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return { path: baseFile.path.replaceAll("\\", "/"), size_bytes: statSync(absolutePath).size, sha256, baseline_sha256: baseFile.sha256 };
}).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const sourceDelta = payloadFiles.filter((file) => file.sha256 !== file.baseline_sha256);
assert.deepEqual(sourceDelta.map((file) => file.path).sort(), expectedDelta);
const sourceTreeSha = createHash("sha256").update(`${payloadFiles.map((file) => `${file.path}  ${file.sha256}`).join("\n")}\n`).digest("hex");

const testResult = JSON.parse(readFileSync(path.join(evidenceRoot, "LOCAL_TESTS.json"), "utf8"));
assert.equal(testResult.exit_code, 0);
assert.equal(testResult.tests, 38);
assert.equal(testResult.passed, 38);
assert.equal(testResult.failed, 0);
assert.equal(testResult.skipped, 0);
const testLogSha = createHash("sha256").update(readFileSync(path.join(evidenceRoot, "LOCAL_TESTS.log"))).digest("hex");
assert.equal(testLogSha, testResult.output_log_sha256);

const buildResult = JSON.parse(readFileSync(path.join(evidenceRoot, "LOCAL_NEXT_BUILD.json"), "utf8"));
assert.equal(buildResult.exit_code, 0);
const buildLogSha = createHash("sha256").update(readFileSync(path.join(evidenceRoot, "LOCAL_NEXT_BUILD.log"))).digest("hex");
assert.equal(buildLogSha, buildResult.output_log_sha256);

const categoryCrosswalk = JSON.parse(readFileSync(path.join(evidenceRoot, "CATEGORY_CROSSWALK.json"), "utf8"));
assert.equal(categoryCrosswalk.base_commit, "6ad880f752e4bcf9b5b95f7941685886af32c35a");
assert.equal(categoryCrosswalk.source.sku_count, 267);
assert.equal(categoryCrosswalk.source.source_category_count, 19);
assert.deepEqual(categoryCrosswalk.source_copy_decisions?.map((decision) => [decision.source_value, decision.state]), [["Листвинница", "unresolved"]]);

const browserResult = JSON.parse(readFileSync(path.join(evidenceRoot, "LOCAL_BROWSER_QA.json"), "utf8"));
assert.equal(browserResult.browser.exact_desktop_1440x900_verified, false);
assert.equal(browserResult.browser.exact_mobile_390x844_verified, false);
assert.equal(browserResult.preview.no_platform_or_business_writes, true);

const artifactPaths = [
  "release-evidence/r6-catalog-ux-r1/RELEASE_MANIFEST.json",
  "release-evidence/catalog-family-home-r1/CATEGORY_CROSSWALK.json",
  "release-evidence/catalog-family-home-r1/SKU_VARIANT_CROSSWALK.json",
  "release-evidence/catalog-family-home-r1/LOCAL_TESTS.log",
  "release-evidence/catalog-family-home-r1/LOCAL_TESTS.json",
  "release-evidence/catalog-family-home-r1/LOCAL_TESTS_COPY_DECISION_FAIL.log",
  "release-evidence/catalog-family-home-r1/LOCAL_TESTS_COPY_DECISION_FAIL.json",
  "release-evidence/catalog-family-home-r1/LOCAL_NEXT_BUILD.log",
  "release-evidence/catalog-family-home-r1/LOCAL_NEXT_BUILD.json",
  "release-evidence/catalog-family-home-r1/LOCAL_BROWSER_QA.md",
  "release-evidence/catalog-family-home-r1/LOCAL_BROWSER_QA.json",
  "release-evidence/catalog-family-home-r1/LOCAL_VALIDATION_ATTEMPTS.md",
  "release-evidence/catalog-family-home-r1/LOCAL_PREVIEW.stdout.log",
  "release-evidence/catalog-family-home-r1/LOCAL_PREVIEW.stderr.log",
  "verification/catalog-family-home-r1/run-tests.mjs",
  "verification/catalog-family-home-r1/site-catalog-family-home.test.mjs",
  "verification/catalog-family-home-r1/generate-sku-crosswalk.mjs",
  "verification/catalog-family-home-r1/materialize-build-context.mjs",
  "verification/catalog-family-home-r1/run-next-build.mjs",
  "verification/catalog-family-home-r1/generate-release-manifest.mjs",
  "verification/catalog-family-home-r1/verify-release-manifest.mjs",
];
const reviewArtifacts = artifactPaths.map((relativePath) => {
  const absolutePath = path.join(root, relativePath);
  const bytes = readFileSync(absolutePath);
  return { path: relativePath, size_bytes: statSync(absolutePath).size, sha256: createHash("sha256").update(bytes).digest("hex") };
}).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

const manifest = {
  schema_version: 1,
  candidate: "listvennitsa-catalog-family-home-r1",
  status: "draft-pr-review-only",
  created_on: "2026-12-05",
  repository: "https://github.com/domosedoff/list",
  branch: "codex/listvennitsa-catalog-family-home-20261205",
  deployment_allowed: false,
  base: {
    branch: "main",
    commit: "6ad880f752e4bcf9b5b95f7941685886af32c35a",
    r6_release_manifest_sha256: baseManifestSha,
    r6_installed_site_manifest_sha256: "ea849ca74edfef808bc65c4b68e3ed699ef4c75331567398106862a3dd93eab2",
  },
  source: {
    snapshot_manifest_sha256: "42c4a0a56c51f5bb7be5e84d8a44a30507dc56e70caf2c5f5bacac0869658362",
    safe_projection_sha256: "017e0da744a7c95c567c38725cf6b2ffea2e40ebfe48464a31157b0277a3329d",
    sku_count: 267,
    exact_source_category_count: 19,
    source_category_sku_dimension_length_unit_preserved: true,
    source_copy_decisions: [{ source_value: "Листвинница", state: "unresolved", raw_value_and_sku_identity_preserved: true }],
  },
  upstream_contracts: {
    platform_release_manifest_sha256: "cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08",
    platform_api_contract_sha256: "d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e",
    platform_mapping_contract_sha256: "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7",
  },
  source_payload: {
    file_count: payloadFiles.length,
    aggregate_sha256: sourceTreeSha,
    files: payloadFiles.map(({ path: relativePath, size_bytes, sha256 }) => ({ path: relativePath, size_bytes, sha256 })),
  },
  source_delta: sourceDelta.map(({ path: relativePath, size_bytes, sha256, baseline_sha256 }) => ({ path: relativePath, size_bytes, sha256, baseline_sha256 })),
  verification: {
    synthetic_tests: { command: testResult.command, node_version: testResult.node_version, tests: testResult.tests, passed: testResult.passed, failed: testResult.failed, skipped: testResult.skipped, log_sha256: testResult.output_log_sha256 },
    next_build: { command: buildResult.command, node_version: buildResult.node_version, next_version: buildResult.next_version, typescript_version: buildResult.typescript_version, exit_code: buildResult.exit_code, output_log_sha256: buildResult.output_log_sha256 },
    local_browser: { result_artifact: "release-evidence/catalog-family-home-r1/LOCAL_BROWSER_QA.json", screenshot_capture_pixels: browserResult.browser.captured_pixels, requested_1440x900_verified: browserResult.browser.exact_desktop_1440x900_verified, requested_390x844_verified: browserResult.browser.exact_mobile_390x844_verified, screenshot_file_exported: browserResult.browser.screenshot_exported_to_file },
  },
  integration_scope: {
    only_fresh_exact_public_feed_rows_create_active_variants_and_prices: true,
    missing_variant_hidden_without_local_fallback: true,
    stale_or_error_feed_keeps_safe_navigation_shell_and_clears_variants_prices_and_purchase_actions: true,
    browser_stock_quantity_or_status: false,
    unsupported_photo_or_application_claims_added: false,
    live_catalog_or_production_tested: false,
    production_or_platform_writes: false,
  },
  open_gates: [
    "Desktop visual capture at exactly 1440x900",
    "Mobile visual capture at exactly 390x844",
    "Docker image / Compose acceptance on the approved runner",
    "Independent main-developer review before merge or deployment",
  ],
  review_artifacts: reviewArtifacts,
};

writeFileSync(path.join(evidenceRoot, "RELEASE_MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  manifest_path: "release-evidence/catalog-family-home-r1/RELEASE_MANIFEST.json",
  source_file_count: manifest.source_payload.file_count,
  source_tree_sha256: sourceTreeSha,
  source_delta_count: manifest.source_delta.length,
  review_artifact_count: reviewArtifacts.length,
  deployment_allowed: manifest.deployment_allowed,
}, null, 2));
