import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ordinal = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const manifestBytes = await readFile(path.join(root, "R27_READINESS_MANIFEST.json"));
const manifest = JSON.parse(manifestBytes.toString("utf8"));
const expected = {
  r6: "ea849ca74edfef808bc65c4b68e3ed699ef4c75331567398106862a3dd93eab2",
  r26: "973c0e4795f7180fa8fc7b5c69e63ffd2bd9b179c115d2f45cdaa7b33c87c066",
  platform: "cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08",
  api: "d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e",
  mapping: "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7",
  health: "b6f2c96179922a7c3624ae2a6d02425b21b4e27870d76299f04577be61a699d1",
};

assert.equal(manifest.candidate, "20261129-public-site-api-adapter-r27-after-logo-r6");
assert.equal(manifest.status, "frozen_local_candidate_for_independent_review");
assert.equal(manifest.deployment_allowed, false);
assert.deepEqual(manifest.parents, {
  live_site_release_manifest_sha256: expected.r6,
  live_site_image: {
    status: "owner_reported_read_only_inventory",
    tag: "listvennitsa-site:20261129-logo-r6",
    image_id: "sha256:a921a3a2b9e11ad5a73a9a790699438ce3a9a7085639681be436a4112010dc86",
  },
  preserved_r26_readiness_manifest_sha256: expected.r26,
  installed_platform_r3_manifest_sha256: expected.platform,
  platform_r3_api_contract_sha256: expected.api,
  platform_r3_mapping_contract_sha256: expected.mapping,
  r6_transport_health_note_sha256: expected.health,
});
assert.equal(manifest.image.tag, "listvennitsa-site:20261129-r27");
assert.equal(manifest.image.compose_behavior, "up --no-build");
assert.equal(manifest.image.target_platform, null);
assert.equal(manifest.image.final_image_id, null);
assert.equal(manifest.image.final_repo_digest, null);
assert.equal(manifest.verification.docker_build.startsWith("NOT_RUN"), true);
assert.equal(manifest.verification.compose_render, "NOT_RUN");
assert.equal(manifest.verification.browser_visual_desktop_mobile, "NOT_VERIFIED");
assert.equal(manifest.verification.live_mapping_profile_tier_token.startsWith("UNVERIFIED"), true);
assert.equal(manifest.verification.production_changes, false);
assert.equal(manifest.verification.live_platform_calls_from_candidate, false);

async function walk(directory, result = []) {
  for (const name of (await readdir(directory)).sort(ordinal)) {
    const absolute = path.join(directory, name);
    const stat = await lstat(absolute);
    assert.equal(stat.isSymbolicLink(), false, `symlink is not allowed: ${absolute}`);
    if (stat.isDirectory()) await walk(absolute, result);
    else {
      assert.equal(stat.isFile(), true, `non-regular file is not allowed: ${absolute}`);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      if (relative !== "R27_READINESS_MANIFEST.json") result.push(relative);
    }
  }
  return result;
}

function treeHash(entries) {
  const canonical = entries.slice().sort((a, b) => ordinal(a.path, b.path))
    .map((entry) => `${entry.path}  ${entry.sha256}\n`).join("");
  return sha256(Buffer.from(canonical, "utf8"));
}

const expectedFiles = manifest.files;
assert.equal(manifest.files_count, expectedFiles.length);
assert.equal(new Set(expectedFiles.map((entry) => entry.path)).size, expectedFiles.length);
for (const entry of expectedFiles) {
  assert.equal(entry.path.includes("\\"), false);
  assert.equal(path.posix.isAbsolute(entry.path), false);
  assert.equal(entry.path.split("/").includes(".."), false);
  assert.match(entry.sha256, /^[a-f0-9]{64}$/u);
}
const actual = (await walk(root)).sort(ordinal);
assert.deepEqual(actual, expectedFiles.map((entry) => entry.path).sort(ordinal));
for (const entry of expectedFiles) {
  const absolute = path.resolve(root, ...entry.path.split("/"));
  assert.equal(absolute.startsWith(root + path.sep), true, `path escapes candidate: ${entry.path}`);
  const bytes = await readFile(absolute);
  assert.equal(bytes.length, entry.size_bytes, `size mismatch: ${entry.path}`);
  assert.equal(sha256(bytes), entry.sha256, `hash mismatch: ${entry.path}`);
}
assert.equal(treeHash(expectedFiles), manifest.candidate_tree_sha256);
const sourceFiles = expectedFiles.filter((entry) => entry.path.startsWith("source/"));
assert.equal(sourceFiles.length, 76);
assert.equal(treeHash(sourceFiles), manifest.source.tree_sha256);
assert.equal(sourceFiles.some((entry) => /(^|\/)(node_modules|\.next|__pycache__)(\/|$)|\.pyc$/u.test(entry.path)), false);

const parentPins = [
  ["BASE_R6_MANIFEST.json", expected.r6],
  ["BASE_R26_READINESS_MANIFEST.json", expected.r26],
  ["PLATFORM_R3_RELEASE_MANIFEST.json", expected.platform],
  ["PLATFORM_R3_PUBLIC_API_CONTRACT.md", expected.api],
  ["PLATFORM_R3_PUBLIC_MAPPING_CONTRACT.md", expected.mapping],
  ["R6_LIVE_PLATFORM_HEALTH_SMOKE.md", expected.health],
];
for (const [relative, digest] of parentPins) assert.equal(sha256(await readFile(path.join(root, relative))), digest, `${relative} pin mismatch`);

const r6 = JSON.parse(await readFile(path.join(root, "BASE_R6_MANIFEST.json"), "utf8"));
const r26 = JSON.parse(await readFile(path.join(root, "BASE_R26_READINESS_MANIFEST.json"), "utf8"));
const sourceMap = new Map(sourceFiles.map((entry) => [entry.path.slice("source/".length), entry.sha256]));
const r6Map = new Map(r6.files.map((entry) => [entry.path, entry.sha256]));
const r26Map = new Map(r26.files.filter((entry) => entry.path.startsWith("source/"))
  .map((entry) => [entry.path.slice("source/".length), entry.sha256]));
const compare = (parentMap) => {
  let preserved = 0;
  let modified = 0;
  let removed = 0;
  for (const [relative, digest] of parentMap) {
    if (!sourceMap.has(relative)) removed += 1;
    else if (sourceMap.get(relative) === digest) preserved += 1;
    else modified += 1;
  }
  const added = [...sourceMap.keys()].filter((relative) => !parentMap.has(relative)).sort(ordinal);
  return { preserved, modified, removed, added };
};
assert.deepEqual(manifest.source.merge_from_r6, compare(r6Map));
assert.deepEqual(manifest.source.merge_from_r26, compare(r26Map));

const synthetic = JSON.parse(await readFile(path.join(root, "verification/R27_SYNTHETIC_RESULT.json"), "utf8"));
const tap = await readFile(path.join(root, "verification/R27_SYNTHETIC_TAP.txt"));
assert.equal(synthetic.overall, "PASS");
assert.equal(synthetic.node.exit_code, 0);
assert.equal(synthetic.node.tests, 40);
assert.equal(synthetic.node.passed, 40);
assert.equal(synthetic.node.failed, 0);
assert.equal(synthetic.python.exit_code, 0);
assert.equal(synthetic.python.tests, 7);
assert.equal(synthetic.python.passed, 7);
assert.equal(synthetic.python.failed, 0);
assert.equal(synthetic.tap_sha256, sha256(tap));
assert.equal(sha256(tap), manifest.verification.synthetic.tap_sha256);

const build = JSON.parse(await readFile(path.join(root, "verification/R27_BUILD_RESULT.json"), "utf8"));
const buildOutput = await readFile(path.join(root, "verification/R27_BUILD_OUTPUT.log"));
const buildText = buildOutput.toString("utf8");
assert.equal(build.exit_code, 0);
assert.equal(sha256(buildOutput), build.output_sha256);
assert.equal(build.output_sha256, manifest.verification.next_build.log_sha256);
assert.equal(build.next_version, "16.4.6");
assert.equal(build.typescript_version, "5.9.3");
assert.equal(build.list_site_env_values_used, false);
assert.match(buildText, /Finished TypeScript/u);
assert.match(buildText, /Generating static pages using 11 workers \(12\/12\)/u);

const compose = (await readFile(path.join(root, "source/deploy/compose.yaml"))).toString("utf8");
const dockerfile = (await readFile(path.join(root, "source/deploy/Dockerfile"))).toString("utf8");
assert.match(compose, /^\s+image:\s*listvennitsa-site:20261129-r27\s*$/mu);
assert.match(dockerfile, /node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb/u);

console.log(JSON.stringify({
  candidate: manifest.candidate,
  manifest_sha256: sha256(manifestBytes),
  files: expectedFiles.length,
  source_files: sourceFiles.length,
  missing: 0,
  extra: 0,
  size_mismatch: 0,
  hash_mismatch: 0,
  synthetic: "40/40 Node + 7/7 Python",
  local_next_build: "PASS; 12 static pages",
  deployment_allowed: false,
}, null, 2));
