import { createHmac, timingSafeEqual } from "node:crypto";
import { deliveryMinimumRub, deliveryOrigin, deliveryRateRubPerKm } from "../app/site-settings";

export const quoteTtlMs = 30 * 60 * 1000;
export type DeliveryQuote = { address: string; meters: number; rubles: number; expiresAt: number; token: string };

export function deliveryAmount(meters: number): number {
  return Math.max(deliveryMinimumRub, Math.round(meters * deliveryRateRubPerKm / 1000));
}

function sign(payload: string, key: string) {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function signWarehouseDelivery(address: string, quote: {meters:number;rubles:number}, key: string, now = Date.now()): DeliveryQuote | null {
  if (key.length < 32 || !address || address.length > 240 || !Number.isSafeInteger(quote.meters) ||
      quote.meters < 0 || quote.meters > 500000 || !Number.isSafeInteger(quote.rubles) || quote.rubles !== deliveryAmount(quote.meters)) return null;
  const expiresAt = now + quoteTtlMs;
  const payload = Buffer.from(JSON.stringify({ address, meters:quote.meters, rubles:quote.rubles, expiresAt })).toString("base64url");
  return { address, ...quote, expiresAt, token:payload+"."+sign(payload,key) };
}

export function verifyDelivery(token: string, key: string, now = Date.now(), allowExpired = false): DeliveryQuote | null {
  if (!/^[\w-]{1,2048}\.[\w-]{43}$/u.test(token) || key.length < 32) return null;
  const [payload, mac] = token.split(".");
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(sign(payload, key)))) return null;
  try {
    const { address, meters, rubles, expiresAt } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof address !== "string" || !address || address.length > 300 || !Number.isSafeInteger(meters) || meters < 0 ||
      (rubles !== undefined && (!Number.isSafeInteger(rubles) || rubles !== deliveryAmount(meters))) || !Number.isSafeInteger(expiresAt) || (!allowExpired && expiresAt <= now)) return null;
    return { address, meters, rubles: rubles ?? deliveryAmount(meters), expiresAt, token };
  } catch { return null; }
}

export function deliveryReady() {
  return Boolean(process.env.LIST_YANDEX_GEOCODER_KEY && process.env.LIST_YANDEX_ROUTER_KEY
    && (process.env.LIST_DELIVERY_SIGNING_KEY?.length ?? 0) >= 32);
}

export async function estimateDelivery(input: string, keys: { geocoder: string; router: string; signing: string },
  fetcher = fetch, now = Date.now()): Promise<DeliveryQuote | null> {
  const geo = new URL("https://geocode-maps.yandex.ru/v1/");
  geo.search = new URLSearchParams({ apikey: keys.geocoder, geocode: input, lang: "ru_RU", format: "json", results: "5" }).toString();
  const options = { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000) } as const;
  const geocoded = await fetcher(geo, options);
  if (!geocoded.ok) throw Error("geocoder_unavailable");
  const collection = (await geocoded.json()).response?.GeoObjectCollection;
  const exact = collection?.featureMember?.map((row: { GeoObject: any }) => row.GeoObject)
    .filter((obj: any) => obj?.metaDataProperty?.GeocoderMetaData?.kind === "house"
      && obj.metaDataProperty.GeocoderMetaData.precision === "exact");
  if (exact?.length !== 1) return null;
  const house = exact[0];
  const address = house.metaDataProperty.GeocoderMetaData.text;
  const point = house.Point?.pos;
  if (typeof address !== "string" || address.length > 300 || !address || typeof point !== "string"
    || !/^-?\d+(?:\.\d+)? -?\d+(?:\.\d+)?$/u.test(point)) return null;
  const [lon,lat] = point.split(" ").map(Number);
  if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
  const route = new URL("https://api.routing.yandex.net/v2/route");
  route.search = new URLSearchParams({ apikey: keys.router, waypoints: deliveryOrigin + "|" + lat + "," + lon,
    mode: "truck", traffic: "disabled" }).toString();
  const response = await fetcher(route, { ...options, signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw Error("route_unavailable");
  const legs = (await response.json()).route?.legs;
  if (!Array.isArray(legs) || legs.length !== 1 || legs[0]?.status !== "OK" ||
    !Array.isArray(legs[0]?.steps) || !legs[0].steps.length) return null;
  const distances = legs[0].steps.map((step: { length: number }) => step.length);
  if (distances.some((n: number) => !Number.isFinite(n) || n < 0)) return null;
  const meters = Math.round(distances.reduce((a: number,b: number) => a+b,0));
  if (!Number.isSafeInteger(meters) || meters > 1_000_000) return null;
  const expiresAt = now + quoteTtlMs;
  const payload = Buffer.from(JSON.stringify({ address, meters, expiresAt })).toString("base64url");
  return { address, meters, rubles: deliveryAmount(meters), expiresAt, token: payload + "." + sign(payload, keys.signing) };
}
