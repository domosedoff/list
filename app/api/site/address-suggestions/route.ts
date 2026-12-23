import { DatabaseSync } from "node:sqlite";
import { addressHints } from "../../../../lib/site-address-index";
import { assertSameOrigin, getSitePublicationConfig, readRequestBody, requestJson } from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";
let db: DatabaseSync | undefined;
let budget = {minute:0, count:0};

export async function POST(request: Request) {
  try {
    if (!assertSameOrigin(request,getSitePublicationConfig().origin)) return requestJson({error:"request_rejected"},403);
    if (request.headers.get("content-type")?.split(";",1)[0] !== "application/json") return requestJson({error:"request_rejected"},415);
    const input = await readRequestBody(request,1024) as {field?:unknown; q?:unknown; city?:unknown; street?:unknown};
    const {field,q,city="",street=""} = input ?? {};
    if ((field!=="city" && field!=="street" && field!=="house")
      || typeof q!=="string" || typeof city!=="string" || typeof street!=="string"
      || [q,city,street].some(text=>text.length>96 || /[\u0000-\u001f\u007f]/u.test(text))) return requestJson({error:"invalid_query"},400);
    const minute = Math.floor(Date.now()/60000);
    if (minute!==budget.minute) budget={minute,count:0};
    if (++budget.count>240) return requestJson({error:"rate_limited"},429);
    db ??= new DatabaseSync("/app/address-index.sqlite3",{readOnly:true});
    return requestJson({items:addressHints(db,field,q,city,street)},200);
  } catch { return requestJson({error:"address_suggestions_unavailable"},503); }
}
