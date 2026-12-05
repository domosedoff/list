// Server-only: this module must not be imported by client components.
export function deliveryQuoteOrigin(): string | null {
  if (process.env.LIST_SITE_DELIVERY_QUOTE_ENABLED !== "true") return null;
  const raw = process.env.LIST_SITE_ORIGIN;
  const geocoderKey = process.env.LIST_SITE_YANDEX_GEOCODER_KEY;
  const routingKey = process.env.LIST_SITE_YANDEX_ROUTING_KEY;
  const lat = process.env.LIST_SITE_DELIVERY_DISPATCH_LAT;
  const lon = process.env.LIST_SITE_DELIVERY_DISPATCH_LON;
  const validKey = /^[A-Za-z0-9_-]{8,128}$/u;
  const validCoordinate = /^-?\d{1,3}(?:\.\d{1,16})?$/u;
  if (!raw || !geocoderKey || !validKey.test(geocoderKey) || !routingKey || !validKey.test(routingKey)
    || !lat || !validCoordinate.test(lat) || Math.abs(Number(lat)) > 90
    || !lon || !validCoordinate.test(lon) || Math.abs(Number(lon)) > 180
    || (Number(lat) === 0 && Number(lon) === 0)) return null;

  try {
    const origin = new URL(raw);
    return origin.protocol === "https:" && raw === origin.origin ? origin.origin : null;
  } catch {
    return null;
  }
}
