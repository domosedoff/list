import assert from "node:assert/strict";
import test from "node:test";
import { cartQuantityAtMinimum, cartQuantityStep, changeCartQuantity } from "../source/app/cart/cart-quantity.ts";

const timber = { kind: "timber", dimensions: "45×90 мм", lengthM: 3 };
const line = (unit, boards, quantity) => ({
  id: "line-1", sku: "41KM-0001", title: "", dimensions: timber.dimensions,
  length: "3 м", grade: "", quantity, unit, boards, roundedQuantity: quantity,
  finishes: [], color: "",
});

test("linear metres change by one exact board and stop at one board", () => {
  const current = line("пог. м", 2, 6);
  assert.equal(cartQuantityStep(current, timber), 3);
  const increased = changeCartQuantity(current, 1, timber);
  assert.equal(increased.boards, 3);
  assert.equal(increased.roundedQuantity, 9);
  const decreased = changeCartQuantity(increased, -1, timber);
  assert.equal(decreased.boards, 2);
  const oneBoard = changeCartQuantity(line("пог. м", 1, 3), -1, timber);
  assert.equal(oneBoard.roundedQuantity, 3);
  assert.equal(cartQuantityAtMinimum(oneBoard, timber), true);
});

test("square metres change by exact board area and stop at one board", () => {
  const current = line("м²", 2, 0.54);
  assert.equal(cartQuantityStep(current, timber), 0.27);
  const increased = changeCartQuantity(current, 1, timber);
  assert.equal(increased.boards, 3);
  assert.equal(increased.roundedQuantity, 0.81);
  const decreased = changeCartQuantity(increased, -1, timber);
  assert.equal(decreased.boards, 2);
  const oneBoard = changeCartQuantity(line("м²", 1, 0.27), -1, timber);
  assert.equal(oneBoard.roundedQuantity, 0.27);
  assert.equal(cartQuantityAtMinimum(oneBoard, timber), true);
  const dimensionsUnknown = { ...timber, dimensions: null };
  assert.equal(cartQuantityStep(current, dimensionsUnknown), null);
  assert.equal(changeCartQuantity(current, 1, dimensionsUnknown), current);
});

test("hardware remains in whole packs/items", () => {
  const hardware = line("уп", null, 2);
  const increased = changeCartQuantity(hardware, 1);
  assert.equal(increased.roundedQuantity, 3);
  const one = changeCartQuantity(line("шт", null, 1), -1);
  assert.equal(one.roundedQuantity, 1);
  assert.equal(cartQuantityAtMinimum(one), true);
});
