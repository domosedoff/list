import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const parentPath = "release-evidence/catalog-family-home-r1/RELEASE_MANIFEST.json";
const parentSha = "cf58326fe588533eabe1f7db10839cd482676b76af959521831a13623ba4877c";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

function entry(relativePath) {
  assert.equal(path.isAbsolute(relativePath), false);
  assert.equal(relativePath.split("/").includes(".."), false);
  const absolute = path.join(root, relativePath);
  const stat = lstatSync(absolute);
  assert.ok(stat.isFile() && !stat.isSymbolicLink());
  assert.ok(realpathSync(absolute).startsWith(root + path.sep));
  const bytes = readFileSync(absolute);
  return { path: relativePath, size_bytes: bytes.length, sha256: sha(bytes) };
}

export function buildManifest() {
  const parentBytes = readFileSync(path.join(root, parentPath));
  assert.equal(sha(parentBytes), parentSha);
  const parent = JSON.parse(parentBytes);
  const baseFiles = new Map(parent.source_payload.files.map((item) => [item.path, item.sha256]));
  const paths = [...baseFiles.keys(), "lib/site-snapshot-refresh.ts"].sort();
  assert.equal(new Set(paths).size, 77);
  const files = paths.map(entry);
  const delta = files.filter((item) => baseFiles.get(item.path) !== item.sha256);
  assert.deepEqual(delta.map((item) => item.path), ["app/site-catalog.ts", "lib/site-snapshot-refresh.ts"]);
  const artifacts = [
    "verification/catalog-refresh-r1/generate-release-manifest.mjs",
    "verification/catalog-refresh-r1/run-tests.mjs",
    "verification/catalog-refresh-r1/site-snapshot-refresh.test.mjs",
    "verification/catalog-refresh-r1/verify-release-manifest.mjs",
  ].map(entry);
  return {
    schema: "site-candidate-manifest-v1",
    candidate: "listvennitsa-catalog-refresh-r1",
    deployment_allowed: false,
    base: {
      branch: "main",
      commit: "6ad880f752e4bcf9b5b95f7941685886af32c35a",
      parent_commit: "6cae8d1f1760fad5611a67a40ddb3d54a30a0817",
      parent_manifest_sha256: parentSha,
    },
    scope: "Refresh expired or unavailable catalog snapshots without exposing stale prices or stock.",
    source_payload: {
      file_count: files.length,
      aggregate_sha256: sha(files.map((item) => item.path + "  " + item.sha256).join("\n") + "\n"),
      files,
    },
    source_delta: delta,
    verification_artifacts: artifacts,
    boundaries: { intake_enabled: false, stock_fields_in_browser: false, production_deployed: false },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const dir = path.join(root, "release-evidence/catalog-refresh-r1");
  const bytes = JSON.stringify(buildManifest(), null, 2) + "\n";
  writeFileSync(path.join(dir, "RELEASE_MANIFEST.json"), bytes);
  writeFileSync(path.join(dir, "RELEASE_MANIFEST.sha256"), sha(bytes) + "  RELEASE_MANIFEST.json\n");
  console.log("manifest sha256=" + sha(bytes));
}
