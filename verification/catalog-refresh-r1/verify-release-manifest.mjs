import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildManifest } from "./generate-release-manifest.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = path.join(root, "release-evidence/catalog-refresh-r1");
const bytes = readFileSync(path.join(dir, "RELEASE_MANIFEST.json"));
const sha = createHash("sha256").update(bytes).digest("hex");
assert.equal(readFileSync(path.join(dir, "RELEASE_MANIFEST.sha256"), "utf8"), sha + "  RELEASE_MANIFEST.json\n");
assert.deepEqual(JSON.parse(bytes), buildManifest());
console.log("verified 77 source files and 4 verification artifacts; manifest sha256=" + sha);
