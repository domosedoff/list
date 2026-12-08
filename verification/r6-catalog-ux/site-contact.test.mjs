import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as contact } from "../../app/api/site/contact/route.ts";
import { contactConfiguration } from "../../app/contacts/contact-version.ts";

test("обратная связь проходит только напрямую на выделенный российский домен", (t) => {
  const keys = ["LIST_SITE_CONTACT_ENABLED","LIST_SITE_CONSENT_POLICY_VERSION","LIST_SITE_RU_CONTACT_URL"];
  const old = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  assert.equal(contactConfiguration(), null);
  const endpoint = "https://forms-list.complexmedia.ru/contact";
  process.env.LIST_SITE_CONTACT_ENABLED = "true";
  process.env.LIST_SITE_CONSENT_POLICY_VERSION = "fixture-v1";
  process.env.LIST_SITE_RU_CONTACT_URL = "https://kb.complexmedia.ru/api/site/contact";
  assert.equal(contactConfiguration(), null);
  process.env.LIST_SITE_RU_CONTACT_URL = endpoint;
  assert.deepEqual(contactConfiguration(), {version:"fixture-v1",endpoint});
  assert.equal(contact().status, 503);
});
