import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ordinal = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const manifestBytes = await readFile(path.join(root, "R28_READINESS_MANIFEST.json"));
const manifest = JSON.parse(manifestBytes.toString("utf8"));
const parentManifestSha = "1e09298cb4cd6a44dd57ae50b0a5d1e541b1b55cf86ac7fd399762c060513902";
assert.equal(manifest.candidate, "20261129-public-site-api-adapter-r28-positive-cart-validation");
assert.equal(manifest.status, "frozen_local_test_candidate_for_independent_review");
assert.equal(manifest.deployment_allowed, false);
assert.equal(manifest.parents.r27_readiness_manifest_sha256, parentManifestSha);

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

const actual = await walk(root);
assert.equal(actual.length, manifest.files.length);
assert.equal(manifest.file_count, manifest.files.length);
for (let index = 0; index < actual.length; index += 1) {
  assert.deepEqual(actual[index], manifest.files[index], `file mismatch: ${manifest.files[index]?.path ?? actual[index].path}`);
}
assert.equal(treeHash(actual), manifest.candidate_tree_sha256);

const parentBytes = await readFile(path.join(root, "R27_READINESS_MANIFEST.json"));
assert.equal(sha256(parentBytes), parentManifestSha);
const parent = JSON.parse(parentBytes.toString("utf8"));
assert.equal(parent.source.tree_sha256, manifest.parents.r27_source_tree_sha256);
const parentResultBytes = await readFile(path.join(root, "verification/R27_SYNTHETIC_RESULT.json"));
const parentResult = JSON.parse(parentResultBytes.toString("utf8"));
assert.equal(sha256(parentResultBytes), manifest.verification.parent_r27_suite.inherited_result_sha256);
assert.equal(parentResult.overall, "PASS");
assert.equal(parentResult.node.tests, manifest.verification.parent_r27_suite.node_tests);
assert.equal(parentResult.node.passed, manifest.verification.parent_r27_suite.node_passed);
assert.equal(parentResult.node.failed, manifest.verification.parent_r27_suite.node_failed);
assert.equal(parentResult.python.tests, manifest.verification.parent_r27_suite.python_tests);
assert.equal(parentResult.python.passed, manifest.verification.parent_r27_suite.python_passed);
assert.equal(parentResult.python.failed, manifest.verification.parent_r27_suite.python_failed);
const parentSource = new Map(parent.files.filter((entry) => entry.path.startsWith("source/"))
  .map((entry) => [entry.path.slice("source/".length), entry.sha256]));
const source = actual.filter((entry) => entry.path.startsWith("source/"))
  .map((entry) => ({ path: entry.path.slice("source/".length), sha256: entry.sha256 }));
assert.equal(source.length, parent.source.file_count);
const sourceMap = new Map(source.map((entry) => [entry.path, entry.sha256]));
const changes = [];
for (const [relative, digest] of parentSource) {
  assert.equal(sourceMap.has(relative), true, `R27 source missing: ${relative}`);
  if (sourceMap.get(relative) !== digest) changes.push(relative);
}
assert.deepEqual([...sourceMap.keys()].filter((relative) => !parentSource.has(relative)), []);
assert.deepEqual(changes, ["lib/site-public-preview-fixture.ts"]);

const fixture = await readFile(path.join(root, "source/lib/site-public-preview-fixture.ts"), "utf8");
assert.match(fixture, /sku:\s*"41KM-0015"/u);
assert.match(fixture, /key:\s*"length", value:\s*"3", unit:\s*"m"/u);
assert.match(fixture, /key:\s*"thickness", value:\s*"50", unit:\s*"mm"/u);
assert.match(fixture, /key:\s*"width", value:\s*"50", unit:\s*"mm"/u);
assert.doesNotMatch(fixture, /^\s*(?:quantity|available|availability|stock|warehouse|cost|wholesale)\s*:/imu);

const flowResultBytes = await readFile(path.join(root, "verification/R28_FLOW_RESULT.json"));
const flowResult = JSON.parse(flowResultBytes.toString("utf8"));
const tapBytes = await readFile(path.join(root, "verification/R28_FLOW_TAP.txt"));
assert.equal(flowResult.status, "PASS");
assert.equal(flowResult.exit_code, 0);
assert.equal(flowResult.tests, 1);
assert.equal(flowResult.passed, 1);
assert.equal(flowResult.failed, 0);
assert.equal(flowResult.actual_live_calls, false);
assert.equal(flowResult.production_changes, false);
assert.equal(sha256(tapBytes), flowResult.tap_sha256);
assert.equal(sha256(tapBytes), manifest.verification.exact_cart_flow.tap_sha256);
assert.equal(sha256(flowResultBytes), manifest.verification.exact_cart_flow.result_sha256);
assert.match(tapBytes.toString("utf8"), /ok 1 - 41KM-0015 runs from synthetic retail catalog through the cart and private validator/u);

const browserScenario = await readFile(path.join(root, "verification/site-r28-browser-scenario.md"), "utf8");
assert.match(browserScenario, /Status: prepared, not run/u);
assert.match(browserScenario, /41KM-0015/u);
assert.match(browserScenario, /network namespace/u);
assert.match(browserScenario, /generic unavailable/u);
assert.equal(manifest.verification.browser_scenario.status, "PREPARED_NOT_RUN_NO_DOM_OR_APPROVED_PREVIEW_ROUTE");
assert.equal(sha256(Buffer.from(browserScenario)), manifest.verification.browser_scenario.file_sha256);

process.stdout.write(`${JSON.stringify({
  candidate: manifest.candidate,
  manifest_sha256: sha256(manifestBytes),
  files_verified: actual.length,
  source_files: source.length,
  source_changes_from_r27: changes,
  flow_test: `${flowResult.passed}/${flowResult.tests} PASS`,
  browser_scenario: "prepared; not run",
  deployment_allowed: false,
}, null, 2)}\n`);
