import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { getPublishedContent, handleSiteContentMedia, parsePublishedContent } from "../../lib/site-content.ts";
import { resolveBusinessPhone } from "../../lib/business-phone.ts";
import { GET } from "../../app/api/site/content/[assetId]/route.ts";

const id = "dba4f6be-9ff9-4fa0-bf19-b328ef338ffb";
const publicId = "a".repeat(32);
const contentPath = `/api/public/site/${publicId}/content`;
const origin = "https://list.example";
const defaults = { fields: {}, images: {} };
const publish = (fields = {}, images = {}) => ({ ok: true, version: 2, fields, images });
const json = (data) => Response.json(data);
const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

function setup(t) {
  const variables = {
    LIST_SITE_CONTENT_FEED_ENABLED: "true",
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_ORIGIN: origin,
    LIST_SITE_PUBLIC_ID: publicId,
    LIST_SITE_STOCK_VALIDATION_TOKEN: "never-forward-this-token",
  };
  const old = {};
  for (const [key, value] of Object.entries(variables)) {
    old[key] = process.env[key];
    process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("copies only permitted plain texts and converts asset IDs into same-origin URLs", () => {
  assert.deepEqual(parsePublishedContent(publish(
    { "home.title": "  <script>text only</script> ", "unknown.title": "discard" },
    { "home.heroPhoto": id, "unknown.image": "https://outside.example/image.jpg" },
  )), {
    fields: { "home.title": "<script>text only</script>" },
    images: { "home.heroPhoto": `/api/site/content/${id}` },
  });
});

test("invalid versions/shape/text/media make the feed use safe built-ins", () => {
  const cases = [
    null, { ...publish(), version: 0 }, { ...publish(), version: 1.5 },
    { ...publish(), draft: {} }, publish([]), publish({ "home.title": "" }),
    publish({ "home.title": "\u0000" }), publish({ "home.title": "a".repeat(1201) }),
    publish({}, { "home.heroPhoto": "https://outside.example/photo.jpg" }),
    publish({}, { "home.heroPhoto": "../../etc" }),
  ];
  for (const value of cases) assert.equal(parsePublishedContent(value), null);
});

test("fetches published content with independent flag, fixed origin and anonymous no-store request", async (t) => {
  setup(t);
  const result = await getPublishedContent(async (url, options) => {
    assert.equal(url.origin, "https://kb.complexmedia.ru");
    assert.equal(url.pathname, contentPath);
    assert.deepEqual(options.headers, { accept: "application/json", origin });
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    return json(publish({ "finishing.title": "Опубликованная отделка" }));
  });
  assert.deepEqual(result, { fields: { "finishing.title": "Опубликованная отделка" }, images: {} });
});

test("disabled config, malformed/rejected/oversized body or network failure uses built-ins", async (t) => {
  setup(t);
  let calls = 0;
  const fetcher = async () => {
    calls++;
    return json(publish());
  };
  process.env.LIST_SITE_CONTENT_FEED_ENABLED = "false";
  assert.deepEqual(await getPublishedContent(fetcher), defaults);
  process.env.LIST_SITE_CONTENT_FEED_ENABLED = "true";
  process.env.LIST_SITE_API_BASE_URL = "https://outside.example";
  assert.deepEqual(await getPublishedContent(fetcher), defaults);
  assert.equal(calls, 0);
  process.env.LIST_SITE_API_BASE_URL = "https://kb.complexmedia.ru";
  for (const respond of [
    () => new Response(null, { status: 404 }),
    () => new Response("<html>not JSON</html>", { headers: { "Content-Type": "application/json" } }),
    () => new Response(new Uint8Array(768 * 1024 + 1), { headers: { "Content-Type": "application/json" } }),
    () => { throw new Error("offline"); },
  ]) assert.deepEqual(await getPublishedContent(async () => respond()), defaults);
});

test("media BFF relays only allowed signed formats with no-store and same-origin protection", async (t) => {
  setup(t);
  const response = await handleSiteContentMedia(id, async (url, options) => {
    assert.equal(url.origin, "https://kb.complexmedia.ru");
    assert.equal(url.pathname, `${contentPath}/media/${id}`);
    assert.deepEqual(options.headers, { accept: "image/jpeg, image/png, image/webp", origin });
    assert.equal(options.redirect, "error");
    return new Response(png, { headers: {
      "Content-Type": "image/png", "X-Platform-Private": publicId, "Set-Cookie": "test=private", "Cache-Control": "public",
    } });
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(response.headers.get("x-platform-private"), null);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), png);
});

test("media BFF refuses traversal IDs, redirects, disallowed formats, forged MIME and excess bytes", async (t) => {
  setup(t);
  let calls = 0;
  const respond = async () => {
    calls++;
    return new Response(png);
  };
  assert.equal((await handleSiteContentMedia("../catalog", respond)).status, 404);
  assert.equal(calls, 0);
  for (const upstream of [
    new Response(null, { status: 302, headers: { location: "https://outside.example" } }),
    new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } }),
    new Response("<html>spoof</html>", { headers: { "content-type": "image/png" } }),
    new Response(png, { headers: { "content-type": "image/png", "content-length": String(2 * 1024 * 1024 + 1) } }),
    new Response(new Uint8Array(2 * 1024 * 1024 + 1), { headers: { "content-type": "image/png" } }),
  ]) {
    const response = await handleSiteContentMedia(id, async () => upstream);
    assert.equal(response.status, 404);
    assert.equal(await response.text(), "");
    assert.equal(response.headers.get("location"), null);
  }
  const response = await GET(new Request("https://list.example/api/site/content/invalid"), { params: Promise.resolve({ assetId: "invalid" }) });
  assert.equal(response.status, 404);
});

test("renderers use live content, built-in copy/image fallbacks, and keep original links", async () => {
  const page = (path) => readFile(new URL(`../../app/${path}`, import.meta.url), "utf8");
  const [home, finishing, delivery, contacts] = await Promise.all([
    page("page.tsx"), page("finishing/page.tsx"), page("delivery/page.tsx"), page("contacts/page.tsx"),
  ]);
  for (const source of [home, finishing, delivery, contacts]) {
    assert.match(source, /await getPageContent\(\)/);
    assert.match(source, /export const dynamic = "force-dynamic"/);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|kb\.complexmedia|LIST_SITE_PUBLIC_ID/);
    assert.match(source, source === contacts ? /href="\/delivery"/ : /href="\/request/);
  }
  assert.match(home, /fields\["home.title"\] \?\? defaults\["home.title"\]/);
  assert.match(home, /hero \?\? "\/images\/hero-warehouse.png"/);
  assert.match(home, /href: "\/catalog#lumber"/);
  assert.match(finishing, /fields\["finishing.title"\] \?\? <>Почувствовать/);
  assert.match(finishing, /images\["finishing.photo"\] \?\? "\/images\/finishing-oil.png"/);
  assert.match(delivery, /fields\["delivery.title"\] \?\? <>Маршрут/);
  assert.match(delivery, /<AddressDelivery ready=/);
  assert.match(contacts, /fields\["contacts.title"\]/);
  assert.match(contacts, /Дерево, которое подходит вашему проекту/);
  assert.match(contacts, /<PickupMap/);
  assert.match(contacts, /<ContactFeedback/);
  assert.match(contacts, /fields\["contacts.warehouse"\] \?\? defaults\["contacts.warehouse"\]/);
  const template = JSON.parse(await readFile(new URL("../../lib/site-content-defaults.json", import.meta.url), "utf8"));
  assert.equal(template["contacts.warehouse"], "Склад 41-й км");
});


test("publishes safe CMS contact, SEO, and media fields while retaining the default phone", () => {
  const values = { "site.phone": "8 (999) 555-12-34", "seo.homeTitle": "<i>Текст</i>", "contacts.visit": "Будни, 9–18" };
  const photos = { "site.headerLogo": id, "contacts.photo": id, "delivery.photo": id, "catalog.oilCard.photo": id };
  const content = parsePublishedContent(publish(values, photos));
  assert.deepEqual(content.fields, values);
  for (const key of Object.keys(photos)) assert.equal(content.images[key], "/api/site/content/" + id);
  assert.deepEqual(resolveBusinessPhone(content.fields["site.phone"]), { label: values["site.phone"], href: "tel:+79995551234" });
  assert.equal(resolveBusinessPhone("javascript:79995551234").href, "tel:+79689614141");
  assert.equal(resolveBusinessPhone(undefined).href, "tel:+79689614141");
});
