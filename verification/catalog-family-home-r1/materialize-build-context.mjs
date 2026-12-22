import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const qaRoot = realpathSync(path.resolve(root, "..", "listvennitsa-r6-qa-20261124"));
const target = path.resolve(process.argv[2] ?? "");
assert.equal(target, path.join(qaRoot, ".local-catalog-family-home-r1-build"), "only the named disposable QA path is allowed");
assert.equal(lstatSync(target, { throwIfNoEntry: false }), undefined, "disposable build path already exists; inspect it before proceeding");

const baseManifestPath = path.join(root, "release-evidence/r6-catalog-ux-r1/RELEASE_MANIFEST.json");
const baseManifestBytes = readFileSync(baseManifestPath);
const baseManifestSha = createHash("sha256").update(baseManifestBytes).digest("hex");
assert.equal(baseManifestSha, "36599c0f8e65cdb07de3145eec711b6295fafff2b05e7b35261781316cad2568");
const baseManifest = JSON.parse(baseManifestBytes.toString("utf8"));
assert.equal(baseManifest.source_payload.file_count, 76);
const approvedSourceDelta = new Set([
  "app/catalog/catalog-browser.tsx",
  "app/catalog/catalog-taxonomy.ts",
  "app/catalog/catalog.module.css",
  "app/catalog/page.tsx",
  "app/page.tsx",
  "styles.css",
]);

mkdirSync(target, { recursive: false });
const entries = [];
for (const entry of baseManifest.source_payload.files) {
  const source = path.join(root, entry.path);
  const sourceStat = lstatSync(source);
  assert.equal(sourceStat.isFile(), true, `source is not a regular file: ${entry.path}`);
  assert.equal(sourceStat.isSymbolicLink(), false, `source is a symlink: ${entry.path}`);
  assert.ok(realpathSync(source).startsWith(`${root}${path.sep}`), `source escaped exact checkout: ${entry.path}`);
  const bytes = readFileSync(source);
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (!approvedSourceDelta.has(entry.path)) {
    assert.equal(sha, entry.sha256, `unexpected source change: ${entry.path}`);
  }
  const targetPath = path.join(target, entry.path);
  mkdirSync(path.dirname(targetPath), { recursive: true });
  copyFileSync(source, targetPath);
  entries.push({ path: entry.path.replaceAll("\\", "/"), sha256: sha });
}
entries.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
const tree = createHash("sha256").update(`${entries.map((entry) => `${entry.path}  ${entry.sha256}`).join("\n")}\n`, "utf8").digest("hex");
console.log(JSON.stringify({
  base_manifest_sha256: baseManifestSha,
  source_file_count: entries.length,
  source_tree_sha256: tree,
  output_path: target,
}, null, 2));
