import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ordinal = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const parentManifestSha = "1e09298cb4cd6a44dd57ae50b0a5d1e541b1b55cf86ac7fd399762c060513902";

async function walk(directory, result = []) {
  for (const name of (await readdir(directory)).sort(ordinal)) {
    const absolute = path.join(directory, name);
    const stat = await lstat(absolute);
    assert.equal(stat.isSymbolicLink(), false, `symlink is not allowed: ${absolute}`);
    if (stat.isDirectory()) await walk(absolute, result);
    else {
      assert.equal(stat.isFile(), true, `non-regular file is not allowed: ${absolute}`);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      if (relative !== "R28_READINESS_MANIFEST.json") {
        const bytes = await readFile(absolute);
        result.push({ path: relative, size_bytes: bytes.length, sha256: sha256(bytes) });
      }
    }
  }
  return result.sort((a, b) => ordinal(a.path, b.path));
}

function treeHash(entries) {
  return sha256(Buffer.from(entries.slice().sort((a, b) => ordinal(a.path, b.path))
    .map((entry) => `${entry.path}  ${entry.sha256}\n`).join(""), "utf8"));
}

const parentBytes = await readFile(path.join(root, "R27_READINESS_MANIFEST.json"));
assert.equal(sha256(parentBytes), parentManifestSha, "R27 parent manifest must remain byte-identical");
const parent = JSON.parse(parentBytes.toString("utf8"));
assert.equal(parent.deployment_allowed, false);
assert.equal(parent.status, "frozen_local_candidate_for_independent_review");
const parentResultBytes = await readFile(path.join(root, "verification/R27_SYNTHETIC_RESULT.json"));
const parentResult = JSON.parse(parentResultBytes.toString("utf8"));
assert.equal(sha256(parentResultBytes), "f8df1cde73f24a44956af60d47dab8e9a9b6096740f449e3f594425d92a23b37");
assert.equal(parentResult.overall, "PASS");
assert.equal(parentResult.node.tests, 40);
assert.equal(parentResult.node.passed, 40);
assert.equal(parentResult.node.failed, 0);
assert.equal(parentResult.python.tests, 7);
assert.equal(parentResult.python.passed, 7);
assert.equal(parentResult.python.failed, 0);
const parentSource = new Map(parent.files.filter((entry) => entry.path.startsWith("source/"))
  .map((entry) => [entry.path.slice("source/".length), entry.sha256]));
const sourceFiles = await walk(path.join(root, "source"));
const sourceMap = new Map(sourceFiles.map((entry) => [entry.path.slice("source/".length), entry.sha256]));
assert.equal(sourceFiles.length, parent.source.file_count);
const changes = [];
for (const [relative, digest] of parentSource) {
  assert.equal(sourceMap.has(relative), true, `parent source file missing: ${relative}`);
  if (sourceMap.get(relative) !== digest) changes.push(relative);
}
assert.deepEqual([...sourceMap.keys()].filter((relative) => !parentSource.has(relative)), []);
assert.deepEqual(changes, ["lib/site-public-preview-fixture.ts"]);

const flowResultBytes = await readFile(path.join(root, "verification/R28_FLOW_RESULT.json"));
const flowResult = JSON.parse(flowResultBytes.toString("utf8"));
const tapBytes = await readFile(path.join(root, "verification/R28_FLOW_TAP.txt"));
assert.equal(flowResult.status, "PASS");
assert.equal(flowResult.exit_code, 0);
assert.equal(flowResult.tests, 1);
assert.equal(flowResult.passed, 1);
assert.equal(flowResult.failed, 0);
assert.equal(flowResult.output_sha256, sha256(tapBytes));
assert.equal(flowResult.tap_sha256, sha256(tapBytes));

const entries = await walk(root);
const manifest = {
  schema_version: 1,
  candidate: "20261129-public-site-api-adapter-r28-positive-cart-validation",
  created_on: "2026-11-29",
  status: "frozen_local_test_candidate_for_independent_review",
  deployment_allowed: false,
  parents: {
    r27_readiness_manifest_sha256: parentManifestSha,
    r27_source_tree_sha256: parent.source.tree_sha256,
  },
  source: {
    file_count: sourceFiles.length,
    tree_sha256: treeHash(sourceFiles),
    changed_from_r27: changes,
    preserved_from_r27: sourceFiles.length - changes.length,
  },
  synthetic_fixture: {
    sku: "41KM-0015",
    display_dimensions: "50 × 50 мм",
    length_m: 3,
    fixture_source: "source/lib/site-public-preview-fixture.ts",
    only_source_change: true,
    contains_stock_or_availability: false,
  },
  verification: {
    parent_r27_suite: {
      inherited_result_sha256: sha256(parentResultBytes),
      node_tests: parentResult.node.tests,
      node_passed: parentResult.node.passed,
      node_failed: parentResult.node.failed,
      python_tests: parentResult.python.tests,
      python_passed: parentResult.python.passed,
      python_failed: parentResult.python.failed,
      rerun_this_revision: false,
    },
    exact_cart_flow: {
      result_file: "verification/R28_FLOW_RESULT.json",
      result_sha256: sha256(flowResultBytes),
      tap_file: "verification/R28_FLOW_TAP.txt",
      tap_sha256: sha256(tapBytes),
      tests: flowResult.tests,
      passed: flowResult.passed,
      failed: flowResult.failed,
    },
    browser_scenario: {
      file: "verification/site-r28-browser-scenario.md",
      file_sha256: sha256(await readFile(path.join(root, "verification/site-r28-browser-scenario.md"))),
      status: "PREPARED_NOT_RUN_NO_DOM_OR_APPROVED_PREVIEW_ROUTE",
    },
    production_changes: false,
    live_platform_calls: false,
  },
  open_gates: [
    "Host-managed browser run of the exact card-to-cart scenario on an approved isolated preview route",
    "Positive site UI render is source-checked in Node regression but not browser-DOM rendered in this environment",
    "R27 Docker image, Compose, live mapping/tier/profile/token/feed acceptance remain separate gates",
  ],
  file_count: entries.length,
  candidate_tree_sha256: treeHash(entries),
  files: entries,
};
await writeFile(path.join(root, "R28_READINESS_MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ candidate: manifest.candidate, manifest_sha256: sha256(Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)), files: entries.length, source_files: sourceFiles.length, changed_from_r27: changes, deployment_allowed: false }, null, 2)}\n`);
