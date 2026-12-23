import assert from "node:assert/strict";
import test from "node:test";
import { rectangularArea } from "../lib/finishing-area.ts";

test("rectangular area accepts decimal commas and rounds to hundredths", () => {
  assert.equal(rectangularArea("4", "3"), 12);
  assert.equal(rectangularArea("2,5", "3.2"), 8);
  assert.equal(rectangularArea("1.234", "2"), 2.47);
});

test("incomplete, negative, non-numeric and unrepresentable dimensions are rejected", () => {
  for (const [a, b] of [["", "3"], ["0", "2"], ["-1", "2"], ["1e6", "2"], ["1,2,3", "1"], ["99999999999999999999", "99999999999999999999"]]) {
    assert.equal(rectangularArea(a, b), null);
  }
});
