/** Server-side content adapter. This is separate from retail, stock validation, and checkout. */
import { cache } from "react";
import { catalogFamilyPhotoKeys } from "./site-family-images";
import { getSitePublicationConfig } from "./site-public-api";

const fieldKeys = [
  "gallery.terraces.title", "gallery.terraces.description", "gallery.terraces.seoTitle", "gallery.terraces.seoDescription", "gallery.terraces.caption1", "gallery.terraces.caption2", "gallery.terraces.caption3", "gallery.terraces.caption4",
  "gallery.woodFinishing.title", "gallery.woodFinishing.description", "gallery.woodFinishing.seoTitle", "gallery.woodFinishing.seoDescription", "gallery.woodFinishing.caption1", "gallery.woodFinishing.caption2", "gallery.woodFinishing.caption3", "gallery.woodFinishing.caption4",
  "gallery.caption1", "gallery.caption2", "gallery.caption3", "gallery.caption4", "gallery.caption5", "gallery.caption6",
  "site.phone",
  "site.footerText",
  "site.requestButton",
  "seo.homeTitle",
  "seo.homeDescription",
  "seo.catalogTitle",
  "seo.catalogDescription",
  "seo.contactsTitle",
  "seo.contactsDescription",
  "seo.deliveryTitle",
  "seo.deliveryDescription",
  "seo.finishingTitle",
  "seo.finishingDescription",
  "catalog.title",
  "catalog.intro",
  "contacts.eyebrow",
  "contacts.warehouse",
  "contacts.visit",
  "delivery.eyebrow",
  "delivery.detail",
  "finishing.eyebrow",
  "finishing.processTitle",
  "finishing.processIntro",
  "finishing.step1Title",
  "finishing.step1Text",
  "finishing.step2Title",
  "finishing.step2Text",
  "finishing.step3Title",
  "finishing.step3Text",
  "finishing.priceNote",
  "home.pickerTitle", "home.pickerIntro", "home.tasksTitle", "home.catalogTitle",
  "home.terraceTitle", "home.terraceBody", "home.indoorFloorTitle", "home.indoorFloorBody",
  "home.facadeTaskTitle", "home.facadeTaskBody", "home.ceilingTitle", "home.ceilingBody",
  "home.falseBeamsTitle", "home.falseBeamsBody",
  "home.eyebrow", "home.title", "home.intro", "home.heroAlt",
  "home.lumberTitle", "home.lumberDescription", "home.facadeTitle", "home.facadeDescription",
  "home.finishingTitle", "home.finishingDescription", "home.finishTitle", "home.finishBody",
  "finishing.title", "finishing.intro", "delivery.title", "delivery.intro",
  "contacts.title", "contacts.intro",
] as const;
const imageKeys = [
  "gallery.terraces.photo1", "gallery.terraces.photo2", "gallery.terraces.photo3", "gallery.terraces.photo4",
  "gallery.woodFinishing.photo1", "gallery.woodFinishing.photo2", "gallery.woodFinishing.photo3", "gallery.woodFinishing.photo4",
  "gallery.photo1", "gallery.photo2", "gallery.photo3", "gallery.photo4", "gallery.photo5", "gallery.photo6",
  "site.headerLogo",
  "site.footerLogo",
  "delivery.photo",
  "contacts.photo",
  "catalog.oilCard.photo",
  "catalog.brushCard.photo",
  "home.heroPhoto", "home.lumberPhoto", "home.facadePhoto",
  "home.finishingPhoto", "home.finishPhoto", "finishing.photo",
  ...catalogFamilyPhotoKeys,
] as const;

// CMS category SEO is keyed by the existing public catalog groups, never by a request parameter.
const catalogSeoFamilyIds = [
  "planken", "lining", "terrace-board", "bar", "parquet", "hardware",
  "oil", "rail", "floorboard", "straight-board", "timber-imitation",
] as const;
type CatalogSeoFamilyId = typeof catalogSeoFamilyIds[number];
type CatalogSeoFieldKey = `catalog.${CatalogSeoFamilyId}.seo${"Title" | "Description"}`;
export type CatalogSeo = { title?: string; description?: string };

export function isCatalogSeoFamilyId(id: string): id is CatalogSeoFamilyId {
  return (catalogSeoFamilyIds as readonly string[]).includes(id);
}

type FieldKey = typeof fieldKeys[number] | CatalogSeoFieldKey;
type ImageKey = typeof imageKeys[number];
export type SiteContent = {
  fields: Partial<Record<FieldKey, string>>;
  images: Partial<Record<ImageKey, string>>;
  skuImages?: Record<string, string>;
  skuSeo?: Record<string, CatalogSeo>;
};

const MAX_CONTENT_BYTES = 768 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 2500;
const ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type MediaType = typeof MEDIA_TYPES[number];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeRecord<K extends string>(
  raw: Record<string, unknown>,
  keys: readonly K[],
  sanitize: (value: unknown) => string | null,
): Partial<Record<K, string>> | null {
  const result: Partial<Record<K, string>> = {};
  for (const key of keys) {
    if (!Object.hasOwn(raw, key)) continue;
    const value = sanitize(raw[key]);
    if (value === null) return null;
    result[key] = value;
  }
  return result;
}

function seoText(value: unknown, limit: number): string | undefined {
  if (typeof value !== "string" || /[\u0000-\u001f\u007f]/u.test(value)) return undefined;
  const text = value.trim();
  return text && text.length <= limit ? text : undefined;
}

function readSkuSeo(value: unknown): Record<string, CatalogSeo> | undefined {
  if (!record(value) || Object.keys(value).length > 1000) return undefined;
  const entries: [string, CatalogSeo][] = [];
  for (const [sku, fields] of Object.entries(value)) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._:/-]{0,119}$/u.test(sku) || sku === "constructor" || sku === "prototype" || !record(fields)) continue;
    const title = Object.hasOwn(fields, "title") ? seoText(fields.title, 120) : undefined;
    const description = Object.hasOwn(fields, "description") ? seoText(fields.description, 320) : undefined;
    if (title || description) entries.push([sku, { ...(title ? { title } : {}), ...(description ? { description } : {}) }]);
  }
  return entries.length ? Object.fromEntries(entries) : undefined;
}

export function parsePublishedContent(raw: unknown): SiteContent | null {
  if (!record(raw) || raw.ok !== true || typeof raw.version !== "number" || !Number.isSafeInteger(raw.version)
    || raw.version < 1 || !record(raw.fields) || !record(raw.images)
    || Object.keys(raw).some((key) => !["ok", "version", "fields", "images", "skuImages", "skuSeo"].includes(key))) return null;
  const fields = sanitizeRecord(raw.fields, [...fieldKeys, ...Object.keys(raw.fields).filter(k => /^gallery\.[a-z][a-z0-9-]{0,39}\.(?:title|description|seoTitle|seoDescription|caption[1-4])$/u.test(k))], (value) => {
    if (typeof value !== "string" || value.length > 1200 || /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f]/u.test(value)) return null;
    return value.trim() || null;
  });
  const images = sanitizeRecord(raw.images, [...imageKeys, ...Object.keys(raw.images).filter(k => /^gallery\.[a-z][a-z0-9-]{0,39}\.photo[1-4]$/u.test(k))],
    (value) => typeof value === "string" && ASSET_ID.test(value) ? `/api/site/content/${value}` : null);
  if (!fields || !images) return null;
  const content: SiteContent = { fields, images };
  for (const id of catalogSeoFamilyIds) {
    const titleKey = `catalog.${id}.seoTitle` as const;
    const descriptionKey = `catalog.${id}.seoDescription` as const;
    const title = Object.hasOwn(raw.fields, titleKey) ? seoText(raw.fields[titleKey], 120) : undefined;
    const description = Object.hasOwn(raw.fields, descriptionKey) ? seoText(raw.fields[descriptionKey], 320) : undefined;
    if (title) content.fields[titleKey] = title;
    if (description) content.fields[descriptionKey] = description;
  }
  const skuSeo = readSkuSeo(raw.skuSeo);
  if (skuSeo) content.skuSeo = skuSeo;
  if (raw.skuImages === undefined) return content;
  if (!record(raw.skuImages) || Object.keys(raw.skuImages).length > 1000) return null;
  const entries: [string, string][] = [];
  for (const [sku, id] of Object.entries(raw.skuImages)) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._:/-]{0,119}$/u.test(sku) || typeof id !== "string" || !ASSET_ID.test(id)) return null;
    entries.push([sku, `/api/site/content/${id}`]);
  }
  return { ...content, skuImages: Object.fromEntries(entries) };
}

function mediaType(response: Response): string {
  return response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() ?? "";
}

async function limitedBytes(response: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/u.test(length) || Number(length) > max)) return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  if (size === 0) return null;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function fetchContentResource<T>(
  suffix: string,
  accept: string,
  fetcher: typeof fetch,
  read: (response: Response) => Promise<T | null>,
): Promise<T | null> {
  if (process.env.LIST_SITE_CONTENT_FEED_ENABLED !== "true") return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const { baseUrl, publicId, origin } = getSitePublicationConfig();
    const url = new URL(`/api/public/site/${publicId}/content${suffix}`, baseUrl);
    const response = await fetcher(url, {
      cache: "no-store", credentials: "omit", redirect: "error",
      headers: { accept, origin }, signal: controller.signal,
    });
    try {
      return response.status === 200 ? await read(response) : null;
    } finally {
      if (response.body && !response.body.locked) void response.body.cancel().catch(() => {});
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/** Missing, disabled, unpublished, or invalid content uses the built-in page copy. */
export async function getPublishedContent(fetcher: typeof fetch = fetch): Promise<SiteContent> {
  const result = await fetchContentResource("", "application/json", fetcher, async (response) => {
    if (mediaType(response) !== "application/json") return null;
    const bytes = await limitedBytes(response, MAX_CONTENT_BYTES);
    if (!bytes) return null;
    return parsePublishedContent(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
  });
  return result ?? { fields: {}, images: {} };
}

function imageSignatureMatches(bytes: Uint8Array, type: MediaType): boolean {
  const startsWith = (signature: number[], offset = 0) =>
    bytes.length >= offset + signature.length && signature.every((byte, index) => bytes[index + offset] === byte);
  if (type === "image/jpeg") return startsWith([0xff, 0xd8, 0xff]);
  if (type === "image/png") return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
}

/** Return only validated image bytes, never upstream response headers, redirects, or credentials. */
export async function handleSiteContentMedia(assetId: string, fetcher: typeof fetch = fetch): Promise<Response> {
  const headers = {
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Referrer-Policy": "no-referrer",
  };
  const notFound = () => new Response(null, { status: 404, headers });
  if (!ASSET_ID.test(assetId)) return notFound();
  const image = await fetchContentResource(`/media/${assetId}`, MEDIA_TYPES.join(", "), fetcher, async (response) => {
    const type = MEDIA_TYPES.find((known) => known === mediaType(response));
    if (!type) return null;
    const bytes = await limitedBytes(response, MAX_IMAGE_BYTES);
    return bytes && imageSignatureMatches(bytes, type) ? { bytes, type } : null;
  });
  return image
    ? new Response(image.bytes, { headers: { ...headers, "Content-Type": image.type, "Content-Length": String(image.bytes.length) } })
    : notFound();
}

// Share one CMS read between the layout, metadata and page during the same render.
export const getPageContent = cache(() => getPublishedContent());
