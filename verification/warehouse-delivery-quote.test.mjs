import assert from "node:assert/strict";
import test from "node:test";
import { deliveryRateRubPerKm, deliveryMinimumRub } from "../app/site-settings.ts";
import { approvedWarehouseQuote } from "../lib/warehouse-delivery-quote.mjs";
const rate = deliveryRateRubPerKm, minimum = deliveryMinimumRub;
test("delivery uses the approved per-kilometre rate and minimum", () => {
  assert.equal(rate, 300); assert.equal(minimum, 3000);
  assert.deepEqual(approvedWarehouseQuote({meters: 12000, rubles: 3600, rateRubPerKm: 300, minimumRub: 3000}, rate, minimum), {meters: 12000, rubles: 3600, rateRubPerKm: 300, minimumRub: 3000});
  assert.equal(approvedWarehouseQuote({meters: 5000, rubles: 3000, rateRubPerKm: 300, minimumRub: 3000}, rate, minimum)?.rubles, 3000);
});
test("rejects a different tariff, inconsistent totals and invalid distances", () => {
  for (const quote of [null, {}, {meters:12000,rubles:3000,rateRubPerKm:150,minimumRub:3000},
    {meters:12000,rubles:3600,rateRubPerKm:300,minimumRub:2000},
    {meters:12000,rubles:3500,rateRubPerKm:300,minimumRub:3000},
    {meters:-1,rubles:3000,rateRubPerKm:300,minimumRub:3000}]) {
    assert.equal(approvedWarehouseQuote(quote, rate, minimum), null);
  }
});
