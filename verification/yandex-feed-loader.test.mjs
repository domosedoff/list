import assert from "node:assert/strict";
import test from "node:test";
import { createYandexFeedLoader } from "../lib/yandex-feed-loader.mjs";

test("concurrent and successive requests share a fresh feed without a false 503", async () => {
  let time = 1000;
  let loads = 0;
  const getFeed = createYandexFeedLoader({ now: () => time, retryDelayMs: 3000 });
  const load = async () => { loads++; return { xml: "<yml_catalog/>", validUntil: 9000 }; };
  const [first, second] = await Promise.all([getFeed(load), getFeed(load)]);
  assert.equal(first.xml, "<yml_catalog/>");
  assert.deepEqual(second, first);
  time = 1001;
  assert.deepEqual(await getFeed(load), first);
  assert.equal(loads, 1);
});

test("a feed is never reused past the upstream expiry", async () => {
  let time = 1000;
  const getFeed = createYandexFeedLoader({ now: () => time });
  assert.ok(await getFeed(async () => ({ xml: "old", validUntil: 1100 })));
  time = 1100;
  assert.equal(await getFeed(async () => ({ xml: "expired", validUntil: 1100 })), null);
});

test("failures are retried after cooldown and never return stale XML", async () => {
  let time = 1000;
  const getFeed = createYandexFeedLoader({ now: () => time, retryDelayMs: 3000 });
  let loads = 0;
  const fail = async () => { loads++; throw new Error("unavailable"); };
  assert.equal(await getFeed(fail), null);
  assert.equal(await getFeed(fail), null);
  assert.equal(loads, 1);
  time = 4000;
  assert.equal((await getFeed(async () => ({ xml: "fresh", validUntil: 8000 }))).xml, "fresh");
});
