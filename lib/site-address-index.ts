import { DatabaseSync } from "node:sqlite";

export type AddressField = "city" | "street" | "house";
export type AddressHint = { value: string; label: string; lat?: number; lon?: number };
export const defaultDeliveryCity = { value: "москва", label: "Москва" };
const streetTypes: Record<string, string> = {
  ул:"улица", улица:"улица", просп:"проспект", "пр-т":"проспект", проспект:"проспект",
  пер:"переулок", переулок:"переулок", ш:"шоссе", шоссе:"шоссе", "б-р":"бульвар",
  бульвар:"бульвар", наб:"набережная", набережная:"набережная", пл:"площадь", площадь:"площадь",
  "пр-д":"проезд", проезд:"проезд", аллея:"аллея", тупик:"тупик",
};
const types = new Set(Object.values(streetTypes));
const key = (text: string) => text.normalize("NFKC").toLowerCase().replaceAll("ё","е").trim();
const capitalize = (text: string) => text.replace(/(^|[ -])([а-яё])/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
const streetLabel = (street: string) => {
  const words = street.split(" ");
  const last = words.at(-1) ?? "";
  const name = capitalize(types.has(last) ? words.slice(0,-1).join(" ") : street);
  return last === "улица" ? "улица " + name : types.has(last) ? name + " " + last : name;
};
const houseKey = (value: string) => key(value).replace(/^(?:дом|д)\.?\s*/u,"")
  .replace(/(?:корпус|корп)\.?/gu,"к").replace(/(?:строение|стр)\.?/gu,"с").replace(/владение\.?/gu,"вл")
  .replace(/\s+/gu,"").replace(/\.(?=\d)/gu,"");
const inBox = (lat:number, lon:number) => lat>=54 && lat<=57 && lon>=35 && lon<=41;

export function addressHints(db: DatabaseSync, field: AddressField, raw: string, city = "", street = ""): AddressHint[] {
  const q = key(raw);
  if (field === "city") {
    if (q.length<2) return [];
    const rows = db.prepare("SELECT DISTINCT city FROM addresses WHERE city>=? AND city<? ORDER BY city LIMIT 8").all(q,q+"\uffff") as {city:string}[];
    return rows.map(({city})=>({value:city,label:capitalize(city)}));
  }
  if (field === "street") {
    if (!city || q.length<2) return [];
    const words = q.replaceAll("."," ").split(/\s+/u).map(w=>streetTypes[w] ?? w);
    const prefix = words.filter(w=>!types.has(w)).join(" ");
    const kind = words.find(w=>types.has(w));
    if (prefix.length<2) return [];
    const rows = db.prepare("SELECT DISTINCT street FROM addresses WHERE city=? AND street>=? AND street<? ORDER BY street LIMIT 80").all(city,prefix,prefix+"\uffff") as {street:string}[];
    return rows.filter(({street})=>!kind || street.endsWith(" "+kind)).slice(0,8)
      .map(({street})=>({value:street,label:streetLabel(street)}));
  }
  const prefix = houseKey(q);
  if (!city || !street || !/^\d[\dа-яa-z/]{0,24}$/u.test(prefix)) return [];
  const rows = db.prepare(`SELECT house,lat,lon FROM addresses WHERE city=? AND street=? AND house>=? AND house<?
    ORDER BY house<>?,house,quality DESC LIMIT 512`).all(city,street,prefix,prefix+"\uffff",prefix) as {house:string;lat:number;lon:number}[];
  const result: AddressHint[] = [];
  for (const first of rows) {
    if (result.length===8) break;
    if (result.some(item=>item.value===first.house) || !inBox(first.lat,first.lon)) continue;
    const candidates = rows.filter(item=>item.house===first.house);
    if (candidates.length>64 || candidates.some(other=>Math.hypot(
      (other.lat-first.lat)*111000, (other.lon-first.lon)*111000*Math.cos(first.lat*Math.PI/180))>30)) continue;
    result.push({value:first.house,label:first.house,lat:first.lat,lon:first.lon});
  }
  return result;
}
