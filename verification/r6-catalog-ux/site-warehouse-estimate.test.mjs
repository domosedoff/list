import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as estimate } from "../../app/api/site/delivery-estimate/route.ts";
import { POST as intake } from "../../app/api/site/intake/route.ts";

test("read-only warehouse estimate has independent flag, consent and validates ERP price",async t=>{
  const keys={
    LIST_SITE_WAREHOUSE_ESTIMATE_ENABLED:"true",LIST_SITE_WAREHOUSE_ESTIMATE_TOKEN:"fixture-site-secret-".repeat(3),
    LIST_SITE_API_BASE_URL:"https://kb.complexmedia.ru",LIST_SITE_PUBLIC_ID:"x".repeat(32),LIST_SITE_ORIGIN:"https://list.complexmedia.ru",
    LIST_SITE_CHECKOUT_ENABLED:"false",
  };
  const before=globalThis.fetch, old=Object.fromEntries(Object.keys(keys).map(key=>[key,process.env[key]]));
  Object.assign(process.env,keys);
  t.after(()=>{
    globalThis.fetch=before;
    for(const [k,v] of Object.entries(old)) {if(v===undefined)delete process.env[k];else process.env[k]=v;}
  });
  const body={address:"Москва, Тверская улица, дом 13",consent:true};
  const send=(payload=body,origin=keys.LIST_SITE_ORIGIN)=>new Request(keys.LIST_SITE_ORIGIN+"/api/site/delivery-estimate",{
    method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(payload),
  });
  let calls=0, rubles=5100;
  globalThis.fetch=async (url,init)=>{
    calls++;
    assert.equal(String(url),"https://kb.complexmedia.ru/api/public/site/"+"x".repeat(32)+"/delivery-estimate");
    assert.equal(init.headers.authorization,"Bearer "+keys.LIST_SITE_WAREHOUSE_ESTIMATE_TOKEN);
    assert.equal(init.redirect,"error");
    assert.deepEqual(JSON.parse(init.body),{address:body.address});
    return Response.json({quote:{meters:25500,rubles,rateRubPerKm:200,minimumRub:3000,privateField:"no"}});
  };
  process.env.LIST_SITE_WAREHOUSE_ESTIMATE_ENABLED="false";
  assert.equal((await estimate(send())).status,503);
  process.env.LIST_SITE_WAREHOUSE_ESTIMATE_ENABLED="true";
  assert.equal((await intake(send())).status,503);
  assert.equal((await estimate(send(body,"https://other.test"))).status,403);
  assert.equal((await estimate(send({...body,consent:false}))).status,400);
  assert.equal(calls,0);
  assert.deepEqual(await (await estimate(send({...body,phone:"never sent"}))).json(),
    {quote:{meters:25500,rubles:5100,rateRubPerKm:200,minimumRub:3000}});
  rubles=1;
  assert.equal((await estimate(send())).status,503);
});
