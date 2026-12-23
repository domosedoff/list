import "./r6-catalog-ux/register-test-loader.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { sendIntake, readPending, savePending, clearPending } from "../lib/site-intake-recovery.ts";
import { generatedProductImage, isBoundGeneratedImage } from "../lib/generated-product-images.mjs";
import { goodsConfig } from "../lib/yandex-feed-config.mjs";
import { renderYandexGoods } from "../lib/yandex-goods.mjs";

const { handleSiteIntake } = await import("../lib/site-intake-adapter.ts");
const { INTAKE_REFERENCE, buildIntakePayload, parseIntakeReceipt } = await import("../lib/site-intake-protocol.ts");
const { findPublishedVariant } = await import("../lib/site-checkout.ts");
const product = { sku:"41KM-0098", kind:"timber", category:"Планкен (прямой)", title:"Лиственница · Планкен (прямой)",
  species:"Листвинница", dimensions:"20 × 140 мм", lengthM:4, grade:"Экстра", unit:null };
const dims = [{key:"length",value:"4",unit:"m"},{key:"thickness",value:"20",unit:"mm"},{key:"width",value:"140",unit:"mm"}];
const now = Date.now();
const item = { sku:product.sku, name:product.title, dimensions:dims,
  price:{amount_kopecks:19000,currency:"RUB",basis_unit:"м2",updated_at:new Date(now-1000).toISOString()} };
const catalog = {freshness:"fresh",as_of:new Date(now-1000).toISOString(),valid_until:new Date(now+120000).toISOString(),items:[item]};
const key = "1b1a2c3d-1234-4567-8abc-123456789abc";
const body = { fulfillment:"pickup", name:"Тест", phone:"+70000000000", comment:"Тестовая заявка",
  consentAccepted:true, consentVersion:"test-v1", website:"", lines:[{sku:product.sku,quantity:"0.59",unit:"м2",
    requested_options:{finish:"",color:"",grade:"Экстра"}}] };
const payload = (input=body, feed=catalog) => buildIntakePayload(input,[product],feed,"test-v1","Самовывоз",findPublishedVariant);
const receipt = {ok:true,receipt_id:"R".repeat(24),replayed:false,order_intake_created:true,status:"request_received",
  order_created:false,reservation_created:false,shortage:false,verification_required:false,message:"received"};
const json = (value,status=200) => Response.json(value,{status});

test("exact unit and dimensions are required; no board estimate is substituted",()=>{
  assert.equal(payload().purpose,"product_request");
  assert.equal(payload().lines[0].quantity,"0.59");
  assert.equal(payload().lines[0].unit,"м2");
  assert.equal(Object.hasOwn(payload().lines[0],"dimensions"),false);
  const lookalike = payload({...body,lines:[{...body.lines[0],unit:"м²"}]});
  assert.equal(lookalike.purpose,"product_verification_request");
  assert.equal(lookalike.lines[0].unit,"м²");
  assert.deepEqual(lookalike.lines[0].attributes,[dims[1],dims[2],dims[0]]); // normalized order is immaterial to platform
  const mismatch = {...catalog,items:[{...item,dimensions:[...dims.slice(0,2),{key:"width",value:"141",unit:"mm"}]}]};
  assert.equal(payload(body,mismatch).purpose,"product_verification_request");
  assert.equal(payload(body,null).purpose,"product_verification_request");
  assert.equal(payload(body,{...catalog,valid_until:new Date(now-1).toISOString()}).purpose,"product_verification_request");
});

test("reject partial, duplicate, over-limit and invalid requests",()=>{
  assert.equal(payload({...body,lines:[]}),null);
  assert.equal(payload({...body,lines:[body.lines[0],body.lines[0]]}),null);
  assert.equal(payload({...body,lines:Array(21).fill(body.lines[0])}),null);
  assert.equal(payload({...body,lines:[{...body.lines[0],quantity:"1e3"}]}),null);
  assert.equal(payload({...body,lines:[{...body.lines[0],sku:"UNKNOWN"}]}),null);
  assert.equal(payload({...body,consentAccepted:false}),null);
  assert.equal(parseIntakeReceipt({...receipt,order_created:true}),null);
  assert.equal(parseIntakeReceipt({...receipt,order_intake_created:false}),null);
});

test("receipt recovery after a lost response performs one platform transaction, without resending PII",async()=>{
  Object.assign(process.env,{
    LIST_SITE_RETAIL_FEED_ENABLED:"true",LIST_SITE_CHECKOUT_ENABLED:"true",LIST_SITE_INTAKE_CONTRACT_ACK:INTAKE_REFERENCE,
    LIST_SITE_CONSENT_POLICY_VERSION:"test-v1",LIST_SITE_API_BASE_URL:"https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID:"A".repeat(32),LIST_SITE_ORIGIN:"https://list.complexmedia.ru"
  });
  const committed=new Map(), calls=[];
  const upstream=async(url,init)=>{
    const k=init.headers["idempotency-key"];
    calls.push({method:init.method,path:new URL(url).pathname});
    if(init.method==="GET") return committed.has(k)
      ? json({...receipt,replayed:true,receipt_recovered:true}) : json({error:"intake_receipt_not_found"},404);
    if(committed.has(k)) return committed.get(k)===init.body ? json({...receipt,replayed:true})
      : json({error:"idempotency_payload_conflict"},409);
    committed.set(k,init.body); return json(receipt);
  };
  let drop=true;
  const browser=async(path,init)=>{
    const headers=new Headers(init.headers);headers.set("origin","https://list.complexmedia.ru");
    const req=new Request("https://list.complexmedia.ru"+path,{...init,headers});
    const result=await handleSiteIntake(req,path.endsWith("/receipt"),{fetcher:upstream,catalog:async()=>catalog});
    if(path==="/api/site/intake"&&drop){drop=false;throw Error("response lost");}
    return result;
  };
  assert.equal((await sendIntake(key,JSON.stringify(body),false,browser)).kind,"unavailable");
  assert.equal(committed.size,1);
  const changed=JSON.stringify({...body,phone:"+70000000001"});
  assert.equal((await sendIntake(key,changed,true,browser)).kind,"received");
  assert.equal(committed.size,1);
  assert.deepEqual(calls.map(c=>c.method),["POST","GET"]);
  const conflict=await handleSiteIntake(new Request("https://list.complexmedia.ru/api/site/intake",{
    method:"POST",headers:{"origin":"https://list.complexmedia.ru","content-type":"application/json","idempotency-key":key},body:changed
  }),false,{fetcher:upstream,catalog:async()=>catalog});
  assert.equal(conflict.status,409);assert.equal(committed.size,1);
});

test("a missing receipt retries the same key, and conflicts never create a replacement key",async()=>{
  const calls=[];
  const fake=async(path,init)=>{
    calls.push({path,key:init.headers["idempotency-key"]});
    return path.endsWith("/receipt") ? json({error:"receipt_not_found"},404) : json({error:"idempotency_conflict"},409);
  };
  assert.equal((await sendIntake(key,JSON.stringify(body),true,fake)).kind,"conflict");
  assert.deepEqual(calls.map(c=>c.key),[key,key]);
  const offline=async()=>json({error:"intake_unavailable"},503);
  assert.equal((await sendIntake(key,JSON.stringify(body),true,offline)).kind,"unavailable");
});

test("session storage contains only a bounded key and timestamp",()=>{
  const map=new Map(), store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  assert.equal(savePending(store,{key,createdAt:now,phone:"+70000000000"}),true);
  assert.deepEqual(readPending(store),{key,createdAt:now});
  assert.doesNotMatch([...map.values()][0],/phone|70000000000|Тест/u);
  clearPending(store);assert.equal(readPending(store),null);
});

test("generated illustrations require exact identity and matching bytes; Yandex never invents a photo",async()=>{
  const image=generatedProductImage(product);assert.ok(image);
  const bytes=await readFile(new URL("../public"+image.path,import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),image.sha256);
  assert.equal(generatedProductImage({...product,grade:"А"}),null);
  assert.equal(isBoundGeneratedImage({...product,photo:"/catalog-illustrations/other.webp"}),false);
  const env={LIST_YML_ENABLED:"true",LIST_SITE_RETAIL_FEED_ENABLED:"true",LIST_SITE_STOCK_VALIDATION_ENABLED:"true",
    LIST_SITE_STOCK_VALIDATION_TOKEN:"A".repeat(43),LIST_YML_SHOP:"Test",LIST_YML_COMPANY:"Test",
    LIST_YML_UNIT_SKUS:product.sku,LIST_YML_GENERATED_IMAGE_APPROVALS:product.sku+"="+image.sha256};
  assert.equal(goodsConfig(env).generatedApprovals.get(product.sku),image.sha256);
  assert.equal(goodsConfig({...env,LIST_YML_GENERATED_IMAGE_APPROVALS:product.sku+"=bad"}),null);
  const p={...product,unit:"м2",title:product.title,description:"Тестовая иллюстрация",categoryId:1,categoryName:product.category,
    photo:image.path,generatedIllustration:true};
  const args={origin:"https://list.complexmedia.ru",shop:"Test",company:"Test",catalog,
    stock:{ok:true,checked_at:catalog.as_of,valid_until:catalog.valid_until,statusBySku:{[product.sku]:"fulfillable"}},products:[p],now};
  assert.match(renderYandexGoods(args),/<picture>https:\/\/list\.complexmedia\.ru\/catalog-illustrations\//u);
  assert.equal(renderYandexGoods({...args,products:[{...p,dimensions:"21 × 140 мм"}]}),null);
  assert.equal(renderYandexGoods({...args,products:[{...p,generatedIllustration:false}]}),null);
});

test("full Yandex generation emits valid XML only for approved exact images and fulfillable fresh variants",async()=>{
  const {generateGoods}=await import("../lib/site-yandex-feed.ts");
  const image=generatedProductImage(product);
  const env={LIST_YML_ENABLED:"true",LIST_SITE_RETAIL_FEED_ENABLED:"true",LIST_SITE_STOCK_VALIDATION_ENABLED:"true",
    LIST_SITE_STOCK_VALIDATION_TOKEN:"A".repeat(43),LIST_YML_SHOP:"Test & Co",LIST_YML_COMPANY:"Test",
    LIST_YML_UNIT_SKUS:product.sku,LIST_YML_GENERATED_IMAGE_APPROVALS:product.sku+"="+image.sha256};
  const config=goodsConfig(env);assert.ok(config);
  let calls=0;
  const check=async lines=>{
    calls++;assert.equal(lines.length,1);assert.equal(lines[0].sku,product.sku);assert.equal(lines[0].unit,"м2");
    return {ok:true,checked_at:catalog.as_of,valid_until:catalog.valid_until,statusBySku:{[product.sku]:"fulfillable"}};
  };
  const xml=await generateGoods(config,catalog,undefined,undefined,check);
  assert.ok(xml);assert.equal(calls,1);
  const {spawnSync}=await import("node:child_process");
  const python=process.platform==="win32"?"python":"python3";
  const parsed=spawnSync(python,["-c","import sys,xml.etree.ElementTree as E,json; r=E.fromstring(sys.stdin.buffer.read()); o=r.find('./shop/offers/offer'); print(json.dumps([o.attrib['id'],o.findtext('price'),o.findtext('picture'),r.findtext('./shop/name')]))"],{input:xml,encoding:"utf8"});
  assert.equal(parsed.status,0,parsed.stderr);
  assert.deepEqual(JSON.parse(parsed.stdout),[product.sku,"190.00","https://list.complexmedia.ru"+image.path,"Test & Co"]);
  const noApproval=goodsConfig({...env,LIST_YML_GENERATED_IMAGE_APPROVALS:product.sku+"="+"0".repeat(64)});
  assert.equal(await generateGoods(noApproval,catalog,undefined,undefined,check),null);assert.equal(calls,1);
  assert.equal(await generateGoods(config,{...catalog,valid_until:new Date(now-1).toISOString()},undefined,undefined,check),null);
  const unavailable=async()=>({ok:true,checked_at:catalog.as_of,valid_until:catalog.valid_until,statusBySku:{[product.sku]:"manager_confirmation_required"}});
  assert.equal(await generateGoods(config,catalog,undefined,undefined,unavailable),null);
});
test("illustrations bind to the actual catalog source records",async()=>{
  const {default:data}=await import("../app/catalog/catalog-products.json");
  for(const sku of ["41KM-0098","INV-4B96E984DF5EAA74"]) {
    const matches=data.products.filter(p=>p.sku===sku);assert.equal(matches.length,1);
    const image=generatedProductImage(matches[0]);assert.ok(image);
    const bytes=await readFile(new URL("../public"+image.path,import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),image.sha256);
  }
});