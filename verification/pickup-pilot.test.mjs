import assert from 'node:assert/strict';
import { isPickupPilotCart } from '../lib/pickup-pilot.ts';
import { POST } from '../app/api/site/intake/route.ts';

const a={ sku:'41KM-0013', unit:'уп', quantity:'1' };
const b={ sku:'41KM-0014', unit:'уп', quantity:'1.0' };
assert.equal(isPickupPilotCart([a,b]),true);
for(const cart of [[],[null],[a,a],[{...b,unit:'шт'}],[{...a,quantity:'2'}],[{...a,sku:'41KM-0010'}]])
  assert.equal(isPickupPilotCart(cart),false);

const origin='https://shop-fixture.invalid';
Object.assign(process.env,{LIST_SITE_CHECKOUT_ENABLED:'true',LIST_SITE_PICKUP_PILOT_ENABLED:'true',
  LIST_SITE_CONSENT_POLICY_VERSION:'fixture-v1',LIST_SITE_API_BASE_URL:'https://kb.complexmedia.ru',
  LIST_SITE_PUBLIC_ID:'a'.repeat(32),LIST_SITE_ORIGIN:origin});
let requests=0;
globalThis.fetch=async(url,params)=>{
  assert.equal(url.origin,'https://kb.complexmedia.ru');
  assert.equal(url.pathname,'/api/public/site/'+'a'.repeat(32)+'/intake');
  const body=JSON.parse(params.body);
  assert.deepEqual(body.lines,[a,b]);
  assert.match(body.message,/Самовывоз/u);
  requests++;
  return Response.json({order_intake_created:true,receipt_id:'r'.repeat(24)});
};
const fixture={name:'Закрытый тест',phone:'+70000000000',website:'',fulfillment:'pickup',
  consentAccepted:true,consentVersion:'fixture-v1',lines:[a,b]};
const submit=(body=fixture)=>POST(new Request(origin+'/api/site/intake',{method:'POST',
  headers:{origin,'content-type':'application/json','idempotency-key':'pickup-only-fixture-v1'},body:JSON.stringify(body)}));
for(const body of [{...fixture,fulfillment:'manual_delivery',address:'Тестовый адрес'},
  {...fixture,lines:[{...a,sku:'41KM-0010'}]},{...fixture,lines:[{...a,quantity:'2'}]},
  {...fixture,lines:[{...a,unit:'шт'}]}]){
  const r=await submit(body);
  assert.equal(r.status,422);
  assert.equal((await r.json()).error,'pickup_pilot_only');
}
assert.equal((await submit({...fixture,consentAccepted:false})).status,400);
assert.equal(requests,0);
const valid=await submit();
assert.equal(valid.status,200);
assert.equal((await valid.json()).receipt,'r'.repeat(24));
assert.equal(requests,1);
process.env.LIST_SITE_CHECKOUT_ENABLED='false';
assert.equal((await submit()).status,503);
assert.equal(requests,1);
console.log('Pickup pilot: 2 pack SKUs permitted, delivery/other SKUs/quantity>1/wrong unit rejected, consent and disabled gate preserved.');
