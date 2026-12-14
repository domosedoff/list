import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRetailDiscountRules,priceCart } from "../../lib/site-cart-pricing.ts";
import { calculateLinePricing } from "../../lib/site-line-pricing.ts";
const rules=parseRetailDiscountRules({rules:[{minimum:30000000,rate:800},{minimum:10000000,rate:400},{minimum:20000000,rate:600}]});
test("only highest attained retail threshold discounts the rounded goods total",()=>{
  assert.deepEqual(priceCart([9999999],rules),{subtotal:9999999,discount:0,total:9999999,rate:0});
  assert.deepEqual(priceCart([5000000,5000000],rules),{subtotal:10000000,discount:400000,total:9600000,rate:400});
  assert.deepEqual(priceCart([18000000,16500000],rules),{subtotal:34500000,discount:2760000,total:31740000,rate:800});
  assert.equal(priceCart([null,10000000],rules),null);
  assert.equal(parseRetailDiscountRules({rules:[{minimum:1,rate:1},{minimum:1,rate:2}]}),null);
});
test("26 running metres of 140 mm stock use 3.64 m² of the exact variant",()=>{
  const item={price:{amount_kopecks:69000,basis_unit:"м2"}};
  const product={kind:"timber",dimensions:"18 × 140 мм",lengthM:2};
  assert.deepEqual(calculateLinePricing(item,product,"пог. м",26),{unitKopecks:9660,lineKopecks:251160,unit:"пог. м",basisQuantity:3.64});
  assert.equal(calculateLinePricing(item,product,"м²",3.64).lineKopecks,251160);
});
