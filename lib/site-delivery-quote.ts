// Server-side candidate only. No public route: any eventual caller must enforce
// address sharing consent and a shared provider request budget before use.
const GEOCODER = "https://geocode-maps.yandex.ru/v1/";
const ROUTER = "https://api.routing.yandex.net/v2/route";
const MAX_ROUTE_METERS = 25_000_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MINIMUM_KOPECKS = 300_000;
const KOPECKS_PER_METER = 30;

type Coordinates = { lat: number; lon: number };
type DeliveryQuote = { ok: true; distanceMeters: number; amountKopecks: number; currency: "RUB" }
  | { ok: false; reason: "exact_address_required" | "delivery_quote_unavailable" };

const unavailable = { ok: false, reason: "delivery_quote_unavailable" } as const;
const exactAddressRequired = { ok: false, reason: "exact_address_required" } as const;

export function deliveryPriceKopecks(distanceMeters: number): number | null {
  return Number.isSafeInteger(distanceMeters) && distanceMeters >= 0 && distanceMeters <= MAX_ROUTE_METERS
    ? Math.max(MINIMUM_KOPECKS, distanceMeters * KOPECKS_PER_METER) : null;
}

function coordinate(value: string | undefined, max: number): number | null {
  if (!value || !/^-?\d{1,3}(?:\.\d{1,16})?$/u.test(value)) return null;
  const number = Number(value);
  return Math.abs(number) <= max ? number : null;
}

function coordinates(lat: string | undefined, lon: string | undefined): Coordinates | null {
  const latitude = coordinate(lat, 90);
  const longitude = coordinate(lon, 180);
  return latitude === null || longitude === null ? null : { lat: latitude, lon: longitude };
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

async function providerJson(endpoint: string, params: Record<string, string>, fetcher: typeof fetch, signal: AbortSignal): Promise<unknown> {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params).toString();
  const response = await fetcher(url, {
    cache: "no-store", credentials: "omit", redirect: "error", signal,
    headers: { accept: "application/json" },
  });
  const length = response.headers.get("content-length");
  if (response.status !== 200 || response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json"
    || (length !== null && (!/^\d+$/u.test(length) || Number(length) > MAX_BODY_BYTES))) {
    await response.body?.cancel();
    throw new Error("delivery_provider");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("delivery_provider");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) throw new Error("delivery_provider");
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode()) as unknown;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// The HTTP geocoder returns longitude first; Routing v2 expects latitude first.
function geocodeResult(value: unknown): Coordinates | null {
  const collection = record(record(record(value)?.response)?.GeoObjectCollection);
  const metadata = record(record(collection?.metaDataProperty)?.GeocoderResponseMetaData);
  const members = collection?.featureMember;
  if (!Array.isArray(members) || members.length > 10) throw new Error("delivery_provider");
  if (metadata?.suggest || metadata?.fix) return null;
  const exact = members.map((member) => record(record(member)?.GeoObject)).filter((geo) => {
    const meta = record(record(geo?.metaDataProperty)?.GeocoderMetaData);
    return meta?.kind === "house" && meta.precision === "exact" && record(meta.Address)?.country_code === "RU";
  });
  if (exact.length !== 1) return null;
  const pos = record(exact[0]?.Point)?.pos;
  if (typeof pos !== "string" || !/^\S+ \S+$/u.test(pos)) throw new Error("delivery_provider");
  const [lon, lat] = pos.split(" ");
  const result = coordinates(lat, lon);
  if (!result) throw new Error("delivery_provider");
  return result;
}

function routeDistanceMeters(value: unknown): number | null {
  const legs = record(record(value)?.route)?.legs;
  if (!Array.isArray(legs) || legs.length !== 1) return null;
  const leg = record(legs[0]);
  if (leg?.status !== "OK" || !Array.isArray(leg.steps) || leg.steps.length === 0) return null;
  let distance = 0;
  for (const item of leg.steps) {
    const step = record(item);
    if (!step || step.mode !== "driving" || typeof step.length !== "number" || !Number.isFinite(step.length) || step.length < 0) return null;
    distance += step.length;
    if (distance > MAX_ROUTE_METERS) return null;
  }
  // Lengths are fractional meters. Round once after adding all road segments.
  return Math.round(distance);
}

/** Returns an estimate only; no fallback distance, storage or order side effects. */
export async function getSiteDeliveryQuote(address: unknown, fetcher: typeof fetch = fetch): Promise<DeliveryQuote> {
  const enabled = process.env.LIST_SITE_DELIVERY_QUOTE_ENABLED === "true";
  const geocoderKey = process.env.LIST_SITE_YANDEX_GEOCODER_KEY;
  const routerKey = process.env.LIST_SITE_YANDEX_ROUTING_KEY;
  const dispatch = coordinates(process.env.LIST_SITE_DELIVERY_DISPATCH_LAT, process.env.LIST_SITE_DELIVERY_DISPATCH_LON);
  const validKey = (key: string | undefined): key is string => !!key && /^[A-Za-z0-9_-]{8,128}$/u.test(key);
  if (!enabled || !validKey(geocoderKey) || !validKey(routerKey) || !dispatch || (dispatch.lat === 0 && dispatch.lon === 0)) return unavailable;
  if (typeof address !== "string" || address.length > 256 || /[\u0000-\u001f\u007f]/u.test(address)) return exactAddressRequired;
  const exactAddress = address.trim();
  if (exactAddress.length < 5 || !/\p{L}/u.test(exactAddress) || !/\d/u.test(exactAddress)) return exactAddressRequired;

  try {
    const signal = AbortSignal.timeout(6_000);
    const destination = geocodeResult(await providerJson(GEOCODER, {
      apikey: geocoderKey, geocode: exactAddress, lang: "ru_RU", format: "json", results: "10",
    }, fetcher, signal));
    if (!destination) return exactAddressRequired;
    const distanceMeters = routeDistanceMeters(await providerJson(ROUTER, {
      apikey: routerKey, waypoints: `${dispatch.lat},${dispatch.lon}|${destination.lat},${destination.lon}`,
      // Omitting results selects the single `route` response, not the `routes` array.
      mode: "driving", traffic: "disabled",
    }, fetcher, signal));
    const amountKopecks = distanceMeters === null ? null : deliveryPriceKopecks(distanceMeters);
    if (distanceMeters === null || amountKopecks === null) return unavailable;
    return { ok: true, distanceMeters, amountKopecks, currency: "RUB" };
  } catch {
    // Never forward provider errors: they may include keys, URLs or addresses.
    return unavailable;
  }
}
