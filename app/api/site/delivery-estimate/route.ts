import { assertSameOrigin, getSitePublicationConfig, readRequestBody, requestJson } from "../../../../lib/site-public-api";
import { warehouseEstimateEnabled } from "../../../../lib/site-warehouse-estimate";

import { signWarehouseDelivery } from "../../../../lib/site-delivery";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unavailable = () => requestJson({error:"delivery_unavailable"},503);
  if (!warehouseEstimateEnabled()) return unavailable();
  try {
    const config = getSitePublicationConfig();
    if (!assertSameOrigin(request,config.origin)) return requestJson({error:"request_rejected"},403);
    if (request.headers.get("content-type")?.split(";",1)[0].trim() !== "application/json") return requestJson({error:"request_rejected"},415);
    const input = await readRequestBody(request,1024) as { address?:unknown; consent?:unknown; checkout?:unknown };
    const address = typeof input?.address === "string" ? input.address.trim() : "";
    if (input?.consent !== true || address.length < 8 || address.length > 240 || /[\u0000-\u001f\u007f]/u.test(address)) {
      return requestJson({error:"invalid_address"},400);
    }
    const signing = input.checkout === true && process.env.LIST_SITE_CHECKOUT_ENABLED === "true" ? process.env.LIST_DELIVERY_SIGNING_KEY ?? "" : "";
    if (input.checkout === true && signing.length < 32) return unavailable();
    const url = new URL(`/api/public/site/${encodeURIComponent(config.publicId)}/delivery-estimate`,config.baseUrl);
    const response = await fetch(url,{method:"POST",headers:{authorization:`Bearer ${process.env.LIST_SITE_WAREHOUSE_ESTIMATE_TOKEN}`,
      "content-type":"application/json"},body:JSON.stringify({address}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
    if (response.status === 422 || response.status === 429) return requestJson({error:"delivery_unavailable"},response.status);
    if (!response.ok || response.headers.get("content-type")?.split(";",1)[0] !== "application/json") return unavailable();
    const reader=response.body?.getReader();
    if (!reader) return unavailable();
    let bytes=0;
    const pieces:Uint8Array[]=[];
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      if ((bytes+=value.byteLength)>1024) { await reader.cancel(); return unavailable(); }
      pieces.push(value);
    }
    const {quote} = JSON.parse(Buffer.concat(pieces).toString("utf8"));
    const {meters,rubles,rateRubPerKm,minimumRub}=quote ?? {};
    if (!Number.isSafeInteger(meters) || meters<0 || meters>500000 || !Number.isSafeInteger(rateRubPerKm) ||
      rateRubPerKm<1 || rateRubPerKm>10000 || !Number.isSafeInteger(minimumRub) || minimumRub<0 || minimumRub>100000 ||
      rubles!==Math.max(minimumRub,Math.round(meters*rateRubPerKm/1000))) return unavailable();
    const estimate={meters,rubles,rateRubPerKm,minimumRub};
    if (input.checkout === true) {
      const signed = signWarehouseDelivery(address,estimate,signing);
      return signed ? requestJson({quote:{...estimate,...signed}},200) : unavailable();
    }
    return requestJson({quote:estimate},200);
  } catch { return unavailable(); }
}
