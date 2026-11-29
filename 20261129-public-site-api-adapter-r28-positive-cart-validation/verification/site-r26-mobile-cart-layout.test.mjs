import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(path.join(root, "source/app/catalog/catalog.module.css"), "utf8");
const mobileStart = css.indexOf("@media (max-width: 420px) {");
assert.notEqual(mobileStart, -1, "mobile breakpoint is required");
const openBrace = css.indexOf("{", mobileStart);
assert.notEqual(openBrace, -1, "mobile breakpoint must open");
let depth = 0;
let mobileEnd = -1;
for (let index = openBrace; index < css.length; index += 1) {
  if (css[index] === "{") depth += 1;
  else if (css[index] === "}") {
    depth -= 1;
    if (depth === 0) {
      mobileEnd = index;
      break;
    }
  }
}
assert.notEqual(mobileEnd, -1, "mobile breakpoint must close");
const mobile = css.slice(mobileStart, mobileEnd + 1);

test("R26 bounds cart grid tracks and stacks cart controls on narrow screens", () => {
  assert.match(mobile, /\.cart\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/su);
  assert.match(mobile, /\.cartList\s*\{[^}]*min-width:\s*0;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/su);
  assert.match(mobile, /\.cartList li\s*\{[^}]*flex-direction:\s*column;[^}]*\}/su);
  assert.match(mobile, /\.cartQuantityControls\s*\{[^}]*align-self:\s*flex-end;[^}]*\}/su);
});
