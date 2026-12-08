import assert from "node:assert/strict";
import { test } from "node:test";
import { deliveryAmount, estimateDelivery, verifyDelivery } from "../../lib/site-delivery.ts";
import { POST as intake } from "../../app/api/site/intake/route.ts";
import { POST as delivery } from "../../app/api/site/delivery/route.ts";

const address="Москва, тестовая улица, дом 1";
const secret="test-key-only-".repeat(4);
const keys={geocoder:"test-geo",router:"test-route",signing:secret};
const geocode=(precision="exact")=>Response.json({response:{GeoObjectCollection:{featureMember:[{
  GeoObject:{metaDataProperty:{GeocoderMetaData:{kind:"house",precision,text:address}},Point:{pos:"37.62 55.75"}}
}]}}});
const routes=()=>Response.json({route:{legs:[{status:"OK",steps:[{length:12000},{length:13500}]}]}});
async function quote(now=Date.now()) {
  return estimateDelivery(address,keys,async url=>{
    if(url.hostname==="geocode-maps.yandex.ru") return geocode();
    assert.equal(url.searchParams.get("waypoints"),"55.616466,37.484060|55.75,37.62");
    assert.equal(url.searchParams.get("mode"),"truck");
    return routes();
  },now);
}

test("тариф и точка отгрузки, расстояние грузового маршрута и подпись",async()=>{
  for(const [meters,amount] of [[12000,3000],[20000,3000],[25500,3825]]) assert.equal(deliveryAmount(meters),amount);
  const now=Date.now(), q=await quote(now);
  assert.equal(q.meters,25500);
  assert.equal(q.rubles,3825);
  assert.equal(verifyDelivery(q.token,secret,now).address,address);
  const [data,mac]=q.token.split(".");
  const forged=Buffer.from(JSON.stringify({address,meters:100,expiresAt:q.expiresAt})).toString("base64url");
  assert.notEqual(forged,data);
  assert.equal(verifyDelivery(forged+"."+mac,secret,now),null);
  assert.equal(verifyDelivery(q.token,secret,q.expiresAt),null);
  assert.equal(await estimateDelivery(address,keys,async url=>{
    assert.equal(url.hostname,"geocode-maps.yandex.ru");
    return geocode("near");
  }),null);
});

test("заявка отправляет проверенный адрес и позиции в CRM, повтор не создаёт дубль",async t=>{
  const before=globalThis.fetch;
  const vars={
    LIST_SITE_CHECKOUT_ENABLED:"true", LIST_SITE_CONSENT_POLICY_VERSION:"fixture-v1",
    LIST_SITE_API_BASE_URL:"https://kb.complexmedia.ru", LIST_SITE_PUBLIC_ID:"a".repeat(32),
    LIST_SITE_ORIGIN:"https://list.example.test", LIST_DELIVERY_SIGNING_KEY:secret,
  };
  const old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
  Object.assign(process.env,vars);
  t.after(()=>{globalThis.fetch=before;for(const [k,v] of Object.entries(old)) {
    if(v===undefined)delete process.env[k];else process.env[k]=v;
  }});
  const q=await quote(), saved=new Map(), fakeReceipt="r".repeat(24);
  let forwarded;
  globalThis.fetch=async (url,init)=>{
    assert.equal(url.origin,"https://kb.complexmedia.ru");
    assert.equal(init.redirect,"error");
    const id=init.headers["idempotency-key"];
    if(url.pathname.endsWith("/receipt")) return saved.has(id)?Response.json(saved.get(id)):Response.json({}, {status:404});
    assert.equal(init.method,"POST");
    forwarded=JSON.parse(init.body);
    if(!saved.has(id))saved.set(id,{order_intake_created:true,receipt_id:fakeReceipt,order_created:false,reservation_created:false});
    return Response.json(saved.get(id));
  };
  const body={name:"Тест",phone:"+79000000000",fulfillment:"delivery",quote:q.token,rubles:1,
    consentAccepted:true,consentVersion:"fixture-v1",lines:[{sku:"SKU-1",quantity:"2.5",unit:"м²"}]};
  const submit=(payload=body, origin=vars.LIST_SITE_ORIGIN)=>intake(new Request(origin+"/api/site/intake",{
    method:"POST",headers:{origin,"content-type":"application/json","idempotency-key":"fixture-key-uuid-1"},
    body:JSON.stringify(payload)
  }));
  assert.equal((await submit(body,"https://evil.example")).status,403);
  assert.equal((await submit({...body,consentAccepted:false})).status,400);
  assert.equal((await submit({...body,quote:"invalid"})).status,422);
  assert.equal(saved.size,0);
  assert.deepEqual(await (await submit()).json(),{receipt:fakeReceipt});
  assert.match(forwarded.message,/25.5 км, 3825 ₽/u);
  assert.deepEqual(forwarded.lines,body.lines);
  assert.deepEqual(await (await submit()).json(),{receipt:fakeReceipt});
  assert.equal(saved.size,1);
  process.env.LIST_SITE_CHECKOUT_ENABLED="false";
  assert.equal((await submit()).status,503);
});

test("расчёт доставки работает отдельно от оформления заказа и требует разрешение на передачу адреса", async t => {
  const values = {
    LIST_SITE_DELIVERY_ENABLED: "true",
    LIST_SITE_CHECKOUT_ENABLED: "false",
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID: "a".repeat(32),
    LIST_SITE_ORIGIN: "https://list.example.test",
    LIST_YANDEX_GEOCODER_KEY: keys.geocoder,
    LIST_YANDEX_ROUTER_KEY: keys.router,
    LIST_DELIVERY_SIGNING_KEY: secret,
  };
  const old = Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
  const before = globalThis.fetch;
  Object.assign(process.env,values);
  t.after(() => {
    globalThis.fetch = before;
    for(const [key,value] of Object.entries(old)) {
      if(value===undefined) delete process.env[key]; else process.env[key]=value;
    }
  });
  let calls = 0;
  globalThis.fetch = async (url, opts) => {
    calls++;
    assert.equal(opts.cache,"no-store");
    if (url.hostname === "geocode-maps.yandex.ru") return geocode();
    assert.equal(url.hostname,"api.routing.yandex.net");
    assert.equal(url.searchParams.get("mode"),"truck");
    return routes();
  };
  const make = (origin=values.LIST_SITE_ORIGIN, allow=true) => new Request(values.LIST_SITE_ORIGIN+"/api/site/delivery", {
    method:"POST", headers:{origin,"content-type":"application/json"},
    body:JSON.stringify({address,addressShareAccepted:allow})
  });
  assert.equal((await delivery(make("https://other.example"))).status,403);
  assert.equal((await delivery(make(undefined,false))).status,400);
  assert.equal(calls,0);
  const response = await delivery(make());
  assert.equal(response.status,200);
  assert.equal((await response.json()).quote.rubles,3825);
  assert.equal(calls,2);
  assert.equal((await intake(make())).status,503);
  process.env.LIST_SITE_DELIVERY_ENABLED = "false";
  assert.equal((await delivery(make())).status,503);
});
