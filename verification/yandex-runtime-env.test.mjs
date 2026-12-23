import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const guard = fileURLToPath(new URL("../deploy/verify_runtime_env.py", import.meta.url));
const python = process.platform === "win32" ? "python" : "python3";
function accepts(lines) {
  const script = "import runpy,sys; guard=runpy.run_path(sys.argv[1]); sys.exit(0 if guard['_safe_environment_names'](sys.stdin.buffer.read()) else 1)";
  const result = spawnSync(python, ["-B", "-c", script, guard], { input: lines, encoding: "utf8" });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.ok(result.status === 0 || result.status === 1);
  return result.status === 0;
}

test("Yandex runtime config requires the private read-only validator and exact approved SKU list", () => {
  const valid = [
    "LIST_SITE_RETAIL_FEED_ENABLED=true",
    "LIST_SITE_STOCK_VALIDATION_ENABLED=true",
    "LIST_SITE_STOCK_VALIDATION_TOKEN=" + "a".repeat(43),
    "LIST_YML_ENABLED=true",
    "LIST_YML_SHOP=Local shop",
    "LIST_YML_COMPANY=Example company",
    "LIST_YML_UNIT_SKUS=SKU-1,SKU-2",
  ].join("\n");
  assert.equal(accepts(valid), true);
  assert.equal(accepts(valid.replace("STOCK_VALIDATION_ENABLED=true", "STOCK_VALIDATION_ENABLED=false")), false);
  assert.equal(accepts(valid.replace("a".repeat(43), "short")), false);
  assert.equal(accepts(valid.replace("SKU-1,SKU-2", "SKU-1,SKU-1")), false);
  assert.equal(accepts(valid.replace("SKU-1,SKU-2", "SKU-1, BAD")), false);
  assert.equal(accepts(valid.replace("LIST_YML_COMPANY=Example company", "LIST_YML_COMPANY=Example $company")), false);
  assert.equal(accepts(valid + "\nUNRECOGNIZED=value"), false);
  assert.equal(accepts("LIST_YML_ENABLED=false"), true);
});
