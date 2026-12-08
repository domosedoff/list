import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as contact } from "../../app/api/site/contact/route.ts";

test("обратная связь по умолчанию выключена; при разрешении пересылает только согласованное обращение без заказа", async (t) => {
  const keys = {
    LIST_SITE_CONTACT_ENABLED: "false",
    LIST_SITE_CHECKOUT_ENABLED: "false",
    LIST_SITE_CONSENT_POLICY_VERSION: "fixture-v1",
    LIST_SITE_API_BASE_URL: "https://kb.complexmedia.ru",
    LIST_SITE_PUBLIC_ID: "a".repeat(32),
    LIST_SITE_ORIGIN: "https://list.example.test",
  };
  const old = Object.fromEntries(Object.keys(keys).map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  Object.assign(process.env, keys);
  const original = { name: "Проверка", phone: "+79000000000", message: "Подбор доски", consentAccepted: true, consentVersion: "fixture-v1" };
  const send = (payload = original, origin = keys.LIST_SITE_ORIGIN, type = "application/json") => contact(new Request(keys.LIST_SITE_ORIGIN + "/api/site/contact", {
    method: "POST", headers: { origin, "idempotency-key": "contact-fixture-key", "content-type": type }, body: JSON.stringify(payload),
  }));
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(url.origin, "https://kb.complexmedia.ru");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers["idempotency-key"], "contact-fixture-key");
    assert.deepEqual(JSON.parse(init.body), {
      purpose: "contact_request", display_name: original.name, phone: original.phone, message: original.message,
      lines: [], consent: {accepted: true, policy_version: "fixture-v1"},
    });
    return Response.json({ order_intake_created: true, receipt_id: "r".repeat(24) });
  };
  assert.equal((await send()).status, 503);
  process.env.LIST_SITE_CONTACT_ENABLED = "true";
  assert.equal((await send(original, "https://different.example")).status, 403);
  assert.equal((await send(original, keys.LIST_SITE_ORIGIN, "text/plain")).status, 415);
  assert.equal((await send({...original, consentAccepted: false})).status, 400);
  assert.equal((await send({...original, website: "spam"})).status, 400);
  assert.equal(calls, 0);
  assert.deepEqual(await (await send()).json(), { receipt: "r".repeat(24) });
  assert.equal(calls, 1);
});
