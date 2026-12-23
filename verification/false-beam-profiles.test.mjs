import assert from "node:assert/strict";
import test from "node:test";
import { falseBeamProfiles } from "../lib/false-beam-profiles.mjs";
test("lists the three requested cross-sections with distinct diagrams", () => {
  assert.deepEqual(falseBeamProfiles.map(p => p.title), ["Г-образная", "П-образная", "О-образная"]);
  assert.equal(new Set(falseBeamProfiles.map(p => p.path)).size, 3);
  assert.equal(falseBeamProfiles.filter(p => p.path.endsWith("Z")).length, 1);
});
