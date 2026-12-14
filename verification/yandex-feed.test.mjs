import assert from 'node:assert/strict';
import { goodsConfig, generateGoods } from '../lib/site-yandex-feed.ts';
const env = {LIST_YML_SHOP:'Тест', LIST_YML_COMPANY:'А & Б', LIST_YML_ENABLED:'true',
 LIST_SITE_CHECKOUT_ENABLED:'true', LIST_SITE_CONSENT_POLICY_VERSION:'v1', LIST_YML_UNIT_SKUS:'41KM-0004'};
for (const key of Object.keys(env)) assert.equal(goodsConfig({...env, [key]:''}),null);
const c = goodsConfig(env);
const sku='41KM-0004';
const images = {[sku]:'/api/site/content/12345678-1234-1234-1234-123456789abc'};
const now=Date.now(), start=new Date(now-1000).toISOString(), end=new Date(now+4000).toISOString();
const item={sku,dimensions:[],price:{currency:'RUB',amount_kopecks:172500,basis_unit:'шт'}};
const catalog={as_of:start,valid_until:end,freshness:'fresh',items:[item]};
async function check(lines) {
 assert.deepEqual(lines,[{sku,dimensions:[],quantity:'1',unit:'шт'}]);
 return {ok:true,statusBySku:{[sku]:'fulfillable'},checked_at:start,valid_until:end};
}
const xml=await generateGoods(c,catalog,images,check);
assert.ok(xml.includes('<price>1725.00</price>'));
assert.ok(xml.includes('<url>https://list.complexmedia.ru/catalog?sku=41KM-0004</url>'));
assert.ok(!/fulfillable|quantity|statusBySku|checked_at|stock/i.test(xml));
for (const items of [[],[item,item],[{...item,price:{...item.price,basis_unit:'уп'}}]]) {
 assert.equal(await generateGoods(c,{...catalog,items},images,assert.fail),null);
}
assert.equal(await generateGoods(c,catalog,{},assert.fail),null);
assert.equal(await generateGoods(c,catalog,{[sku]:'/gallery'},check),null);
assert.equal(await generateGoods(c,catalog,images,async lines=>({...await check(lines),statusBySku:{[sku]:'manager_confirmation_required'}})),null);
process.stdout.write(xml);
