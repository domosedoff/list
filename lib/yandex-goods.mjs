import { isBoundGeneratedImage } from "./generated-product-images.mjs";
const xml = (value) => String(value)
  .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
  .replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]);
const tag = (name, value) => "<"+name+">"+xml(value)+"</"+name+">";
const skuId = /^[A-Za-zА-Яа-я0-9.,/\\()[\]=\-]{1,80}$/u;
const contentPath = /^\/api\/site\/content\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
const hardwareUnits = new Set(["шт", "уп"]);
const areaUnits = new Set(["м2", "м²", "m2", "m²"]);
export function renderYandexGoods({ origin, shop, company, catalog, stock, products, now = Date.now() }) {
  const base = new URL(origin);
  const catStart = Date.parse(catalog?.as_of), stockStart = Date.parse(stock?.checked_at);
  const catExpiry = Date.parse(catalog?.valid_until), stockExpiry = Date.parse(stock?.valid_until);
  if (base.protocol !== "https:" || base.origin !== origin || !shop || !company || !Number.isFinite(now)
    || catalog?.freshness !== "fresh" || stock?.ok !== true
    || !(catStart <= now && now < catExpiry && stockStart <= now && now < stockExpiry)) return null;
  const counts = new Map();
  const prices = new Map();
  for (const item of catalog.items) {
    counts.set(item.sku, (counts.get(item.sku) ?? 0) + 1);
    prices.set(item.sku, item.price);
  }
  const productCounts = new Map();
  for (const p of products) productCounts.set(p.sku, (productCounts.get(p.sku) ?? 0) + 1);
  const rows = [];
  const categories = new Map();
  for (const p of products) {
    const price = prices.get(p.sku);
    if (counts.get(p.sku) !== 1 || productCounts.get(p.sku) !== 1 || !skuId.test(p.sku)
      || !((p.kind === "hardware" && hardwareUnits.has(p.unit)) || (p.kind === "timber" && areaUnits.has(p.unit)))
      || p.unit !== price?.basis_unit
      || price.currency !== "RUB" || !Number.isSafeInteger(price.amount_kopecks) || price.amount_kopecks <= 0
      || !Object.hasOwn(stock.statusBySku, p.sku) || stock.statusBySku[p.sku] !== "fulfillable"
      || !p.description?.trim() || Array.from(p.description).length > 3000 || !p.title?.trim() || Array.from(p.title).length > 150 || !p.categoryName?.trim() || !Number.isSafeInteger(p.categoryId) || p.categoryId <= 0
      || !(contentPath.test(p.photo ?? "") && p.exactPhoto === true
        || p.generatedIllustration === true && isBoundGeneratedImage(p))) continue;
    if (categories.has(p.categoryId) && categories.get(p.categoryId) !== p.categoryName) return null;
    categories.set(p.categoryId, p.categoryName);
    const amount = String(Math.trunc(price.amount_kopecks / 100))+"."+String(price.amount_kopecks % 100).padStart(2,"0");
    const url = new URL("/catalog", base);
    url.searchParams.set("sku", p.sku);
    rows.push('<offer id="'+xml(p.sku)+'" available="true">'+
      tag("url",url)+tag("price",amount)+tag("currencyId","RUR")+tag("categoryId",p.categoryId)+
      tag("picture",new URL(p.photo,base).href)+tag("name",p.title)+tag("description",p.description)+
      '<param name="Единица продажи">'+xml(p.unit)+'</param></offer>');
  }
  if (!rows.length) return null;
  return '<?xml version="1.0" encoding="UTF-8"?>\n<yml_catalog date="'+new Date(Math.min(catStart,stockStart)).toISOString()+'"><shop>'+
    tag("name",shop)+tag("company",company)+tag("url",base.href)+
    '<currencies><currency id="RUR" rate="1"/></currencies><categories>'+
    Array.from(categories, ([id,name]) => '<category id="'+id+'">'+xml(name)+'</category>').join("")+
    '</categories><offers>'+rows.join("")+'</offers></shop></yml_catalog>';
}
