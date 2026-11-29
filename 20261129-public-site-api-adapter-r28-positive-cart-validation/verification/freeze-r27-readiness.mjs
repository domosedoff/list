import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(root, "R27_READINESS_MANIFEST.json");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ordinal = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const expected = {
  r6: "ea849ca74edfef808bc65c4b68e3ed699ef4c75331567398106862a3dd93eab2",
  r26: "973c0e4795f7180fa8fc7b5c69e63ffd2bd9b179c115d2f45cdaa7b33c87c066",
  platform: "cec27210872b9bfaf0d8f3b3dbb376145bf41c1b28be2f0f6e847550fcf7fc08",
  api: "d33442585f26a61d0be21e732fc08bf964cf1c9c4ac9b5bcbf77b67f9813a83e",
  mapping: "7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7",
  healthNote: "b6f2c96179922a7c3624ae2a6d02425b21b4e27870d76299f04577be61a699d1",
};

async function walk(directory, result = []) {
  for (const name of (await readdir(directory)).sort(ordinal)) {
    const absolute = path.join(directory, name);
    const stat = await lstat(absolute);
    assert.equal(stat.isSymbolicLink(), false, `symlink is not allowed: ${absolute}`);
    if (stat.isDirectory()) await walk(absolute, result);
    else {
      assert.equal(stat.isFile(), true, `non-regular file is not allowed: ${absolute}`);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      if (relative !== "R27_READINESS_MANIFEST.json") {
        const bytes = await readFile(absolute);
        result.push({ path: relative, size_bytes: bytes.length, sha256: sha256(bytes) });
      }
    }
  }
  return result;
}

function treeHash(entries) {
  const canonical = entries.slice().sort((a, b) => ordinal(a.path, b.path))
    .map((entry) => `${entry.path}  ${entry.sha256}\n`).join("");
  return sha256(Buffer.from(canonical, "utf8"));
}

const r6Bytes = await readFile(path.join(root, "BASE_R6_MANIFEST.json"));
const r26Bytes = await readFile(path.join(root, "BASE_R26_READINESS_MANIFEST.json"));
const platformBytes = await readFile(path.join(root, "PLATFORM_R3_RELEASE_MANIFEST.json"));
const apiBytes = await readFile(path.join(root, "PLATFORM_R3_PUBLIC_API_CONTRACT.md"));
const mappingBytes = await readFile(path.join(root, "PLATFORM_R3_PUBLIC_MAPPING_CONTRACT.md"));
assert.equal(sha256(r6Bytes), expected.r6);
assert.equal(sha256(r26Bytes), expected.r26);
assert.equal(sha256(platformBytes), expected.platform);
assert.equal(sha256(apiBytes), expected.api);
assert.equal(sha256(mappingBytes), expected.mapping);
assert.equal(sha256(await readFile(path.join(root, "R6_LIVE_PLATFORM_HEALTH_SMOKE.md"))), expected.healthNote);

const r6 = JSON.parse(r6Bytes.toString("utf8"));
const r26 = JSON.parse(r26Bytes.toString("utf8"));
const sourceFiles = await walk(path.join(root, "source"));
assert.equal(sourceFiles.length, 76);
assert.equal(sourceFiles.some((entry) => /(^|\/)(node_modules|\.next|__pycache__)(\/|$)|\.pyc$/u.test(entry.path)), false);
const sourceMap = new Map(sourceFiles.map((entry) => [entry.path.slice("source/".length), entry.sha256]));
const r6Map = new Map(r6.files.map((entry) => [entry.path, entry.sha256]));
const r26Map = new Map(r26.files.filter((entry) => entry.path.startsWith("source/"))
  .map((entry) => [entry.path.slice("source/".length), entry.sha256]));
const compareParent = (parentMap) => {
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
const fromR6 = compareParent(r6Map);
const fromR26 = compareParent(r26Map);
assert.deepEqual(fromR6, { preserved: 50, modified: 13, removed: 0, added: [
  "app/api/site/catalog/route.ts", "app/api/site/intake/receipt/route.ts", "app/api/site/intake/route.ts",
  "app/api/site/stock-validation/route.ts", "app/cart/cart-quantity.ts", "app/cart/pending-intake-storage.ts",
  "app/site-catalog.ts", "deploy/verify_runtime_env.py", "lib/site-checkout.ts", "lib/site-freshness.ts",
  "lib/site-intake-gate.ts", "lib/site-public-api.ts", "lib/site-public-preview-fixture.ts",
] });
assert.deepEqual(fromR26, { preserved: 70, modified: 4, removed: 1, added: [
  "public/images/tonles-logo-slogan-dark.png", "public/images/tonles-logo-slogan-header.svg",
] });

const synthetic = JSON.parse(await readFile(path.join(root, "verification/R27_SYNTHETIC_RESULT.json"), "utf8"));
const tapBytes = await readFile(path.join(root, "verification/R27_SYNTHETIC_TAP.txt"));
assert.equal(synthetic.candidate, "site-public-api-adapter-r27-after-logo-r6");
assert.equal(synthetic.overall, "PASS");
assert.deepEqual(synthetic.node, { ...synthetic.node, exit_code: 0, tests: 40, passed: 40, failed: 0, error: null });
assert.equal(synthetic.python.exit_code, 0);
assert.equal(synthetic.python.tests, 7);
assert.equal(synthetic.python.passed, 7);
assert.equal(synthetic.python.failed, 0);
assert.equal(synthetic.tap_sha256, sha256(tapBytes));

const build = JSON.parse(await readFile(path.join(root, "verification/R27_BUILD_RESULT.json"), "utf8"));
const buildOutput = await readFile(path.join(root, "verification/R27_BUILD_OUTPUT.log"));
const buildText = buildOutput.toString("utf8");
assert.equal(build.exit_code, 0);
assert.equal(build.node_version, "v22.16.0");
assert.equal(build.next_version, "16.4.6");
assert.equal(build.typescript_version, "5.9.3");
assert.equal(build.source_copy, "76-file source-only direct-child scratch; candidate unchanged");
assert.equal(build.list_site_env_values_used, false);
assert.equal(build.telemetry_disabled, true);
assert.equal(sha256(buildOutput), build.output_sha256);
assert.match(buildText, /Finished TypeScript/u);
assert.match(buildText, /Generating static pages using 11 workers \(12\/12\)/u);
assert.match(buildText, /ƒ \/api\/site\/catalog/u);
assert.match(buildText, /ƒ \/api\/site\/stock-validation/u);

const compose = (await readFile(path.join(root, "source/deploy/compose.yaml"))).toString("utf8");
const dockerfile = (await readFile(path.join(root, "source/deploy/Dockerfile"))).toString("utf8");
assert.match(compose, /^\s+image:\s*listvennitsa-site:20261129-r27\s*$/mu);
assert.match(dockerfile, /^FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build$/mu);
assert.match(dockerfile, /^FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS runtime$/mu);

const files = (await walk(root)).sort((a, b) => ordinal(a.path, b.path));
const manifest = {
  schema_version: 1,
  candidate: "20261129-public-site-api-adapter-r27-after-logo-r6",
  status: "frozen_local_candidate_for_independent_review",
  deployment_allowed: false,
  parents: {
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
    r6_transport_health_note_sha256: expected.healthNote,
  },
  source: {
    file_count: sourceFiles.length,
    tree_sha256: treeHash(sourceFiles),
    merge_from_r6: fromR6,
    merge_from_r26: fromR26,
  },
  image: {
    tag: "listvennitsa-site:20261129-r27",
    compose_behavior: "up --no-build",
    node_base_index_digest: "sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb",
    target_platform: null,
    resolved_base_manifest_digest: null,
    final_image_id: null,
    final_repo_digest: null,
  },
  behavior: {
    public_catalog: "explicit selected retail price only; exact mapping; positive stock only; zero-stock rows omitted; no numeric stock/status, supplier cost, wholesale or generic fallback in browser JSON",
    stock_validation: "authenticated site-server to platform read-only validation; browser gets the neutral response; no durable CRM/intake/order/reservation/movement effects",
    runtime_secret: "server-side runtime env file only; canonical Platform host pinned; token not sent to browser bundles/logs/URLs",
    intake_order_reservation: "disabled",
    request_form: "local non-submitting form; no CRM transmission",
  },
  verification: {
    synthetic: {
      status: "PASS",
      node_tests: synthetic.node.tests,
      node_passed: synthetic.node.passed,
      node_failed: synthetic.node.failed,
      node_output_sha256: synthetic.node.output_sha256,
      python_tests: synthetic.python.tests,
      python_passed: synthetic.python.passed,
      python_failed: synthetic.python.failed,
      python_output_sha256: synthetic.python.output_sha256,
      tap_file: "verification/R27_SYNTHETIC_TAP.txt",
      tap_sha256: synthetic.tap_sha256,
      result_file: "verification/R27_SYNTHETIC_RESULT.json",
    },
    next_build: {
      status: "PASS_LOCAL_NEXT_BUILD_ONLY",
      command: build.build,
      node_version: build.node_version,
      next_version: build.next_version,
      typescript_version: build.typescript_version,
      static_pages_generated: 12,
      log_file: "verification/R27_BUILD_OUTPUT.log",
      log_sha256: build.output_sha256,
      result_file: "verification/R27_BUILD_RESULT.json",
      scratch_cleaned: true,
      browser_bundle_marker_scan: "not performed",
    },
    docker_build: "NOT_RUN; local Docker/Podman unavailable",
    compose_render: "NOT_RUN",
    browser_visual_desktop_mobile: "NOT_VERIFIED",
    live_mapping_profile_tier_token: "UNVERIFIED; profile/token/feed remain off",
    live_site_catalog_acceptance: "NOT_RUN",
    production_changes: false,
    live_platform_calls_from_candidate: false,
  },
  open_gates: [
    "Fresh sanitized 41-й км Catalog→Offering→ERP SKU/UOM/dimensions/provenance, warehouse and grant evidence",
    "Explicit active Sale tier and latest posted actual receipt-line cost for exact mapped variants",
    "Approved local/container builder for R27 Docker image, immutable final image ID/RepoDigest and Compose render",
    "Desktop and 390x844 browser/API/network acceptance against the exact R27 image",
    "Platform/server runtime token provisioning and profile/feed activation under main owner review",
    "Post-activation verification of positive-stock publication, zero-stock omission and zero numeric-stock exposure",
  ],
  files_count: files.length,
  candidate_tree_sha256: treeHash(files),
  files,
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
console.log(JSON.stringify({ candidate: manifest.candidate, manifest_path: "R27_READINESS_MANIFEST.json", source_files: sourceFiles.length, files: files.length, source_tree_sha256: manifest.source.tree_sha256, candidate_tree_sha256: manifest.candidate_tree_sha256, deployment_allowed: false }, null, 2));
