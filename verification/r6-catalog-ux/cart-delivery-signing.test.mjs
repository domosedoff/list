import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const lib = readFileSync(new URL("../../lib/site-delivery.ts",import.meta.url),"utf8")
  .replace(/^import \{ deliveryMinimumRub.*site-settings";/m,
    "const deliveryMinimumRub=3000, deliveryRateRubPerKm=150, deliveryOrigin='0,0';");
const {signWarehouseDelivery,verifyDelivery} = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(lib)).toString("base64"));
test("signed warehouse delivery preserves the ERP amount and rejects tampering",()=>{
  const now=100, key="synthetic-key-0123456789-0123456789";
  const quote=signWarehouseDelivery("Москва, Тверская, 13",{meters:20873,rubles:3761},key,now);
  assert.equal(verifyDelivery(quote.token,key,now).rubles,3761);
  assert.equal(verifyDelivery(quote.token,"completely-other-synthetic-test-key",now),null);
  assert.equal(verifyDelivery(quote.token,key,quote.expiresAt),null);
  assert.equal(verifyDelivery(quote.token,key,quote.expiresAt,true).rubles,3761);
  assert.equal(signWarehouseDelivery("Москва, Тверская, 13",{meters:500001,rubles:3761},key,now),null);
});
