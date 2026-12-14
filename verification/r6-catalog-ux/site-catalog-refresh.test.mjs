import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";

const viewSource = readFileSync(new URL("../../app/site-catalog.ts", import.meta.url), "utf8");
const freshnessSource = readFileSync(new URL("../../lib/site-freshness.ts", import.meta.url), "utf8");
const compile = (code) => stripTypeScriptTypes(code, { mode: "strip" })
  .replace(/^import .*?;\n/gmu, "")
  .replace(/^export /gmu, "");

function simulate(responses, { wallSkew = 0, dateOffset = -1_000 } = {}) {
  const start = Date.parse("2026-12-05T00:00:00Z");
  let now = start, cleanup, id = 0, calls = 0;
  const states = [];
  const queue = new Map();
  const events = () => {
    const listeners = new Map();
    return {
      addEventListener: (key, fn) => listeners.set(key, fn),
      removeEventListener: (key, fn) => { if (listeners.get(key) === fn) listeners.delete(key); },
      emit: (key) => listeners.get(key)?.()
    };
  };
  const win = { ...events(), setTimeout(fn, ms) { queue.set(++id, [now + ms, fn]); return id; }, clearTimeout(handle) { queue.delete(handle); } };
  const doc = { ...events(), visibilityState: "visible" };
  const nav = { onLine: true };
  const ctx = {
    navigator: nav, document: doc, window: win, AbortController, Date: class extends Date { static now() { return now + wallSkew; } }, performance: { now: () => now - start },
    useState(initial) { const i=states.push(initial)-1; return [initial, next => { states[i] = typeof next === "function" ? next(states[i]) : next; }]; },
    useRef(value) { return { current: value }; },
    useEffect(effect) { cleanup = effect(); },
    fetch: async (url) => {
      calls += 1;
      assert.equal(url, "/api/site/catalog");
      const next = responses.shift();
      if (typeof next === "number") await new Promise((resolve) => win.setTimeout(resolve, next));
      if (typeof next !== "function") throw Error("test feed unavailable");
      return { ok: true, headers: { get: (name) => name === "date" && dateOffset !== null ? new Date(now + dateOffset).toUTCString() : null }, json: async () => next(now) };
    }
  };
  const settle = async () => { for (let j = 0; j < 8; j++) await Promise.resolve(); };
  runInNewContext("Object.hasOwn = undefined;\n" + compile(freshnessSource) + compile(viewSource) + "\nuseSiteCatalog();", ctx);
  return {
    async advance(ms) {
      const end = now + ms;
      await settle();
      for (;;) {
        const next = [...queue.entries()].sort((a, b) => a[1][0] - b[1][0])[0];
        if (!next || next[1][0] > end) break;
        const [handle, [at, fn]] = next;
        queue.delete(handle); now = at; fn(); await settle();
      }
      now = end; await settle();
    },
    get state() { return states[0]; }, get calls() { return calls; },
    get win() { return win; }, get doc() { return doc; }, get nav() { return nav; },
    cleanup: () => cleanup()
  };
}

const fresh = (sku) => (now) => ({ mode: "live", catalog: {
  freshness: "fresh", as_of: new Date(now).toISOString(), valid_until: new Date(now + 60_000).toISOString(),
  items: [{ sku, name: sku, dimensions: [], price: { amount_kopecks: 100, currency: "RUB", basis_unit: "м²", updated_at: new Date(now).toISOString() } }]
}, products: [{ sku, kind: "lumber", category: "test", title: sku, species: null, dimensions: null,
  lengthM: null, lengthLabel: null, grade: null, unit: "м²", specs: [] }] });

test("catalog refresh replaces the old SKU before its price expiry", async () => {
  const sim = simulate([fresh("sold-out-later"), fresh("still-in-stock")]);
  try {
    await sim.advance(44_999);
    assert.equal(sim.calls, 1);
    assert.equal(sim.state.catalog.items[0].sku, "sold-out-later");
    await sim.advance(1);
    assert.equal(sim.calls, 2);
    assert.equal(sim.state.catalog.items[0].sku, "still-in-stock");
    await sim.advance(9000);
    assert.equal(sim.state.status, "fresh");
  } finally { sim.cleanup(); }
});

test("catalog keeps product selection but discards expired prices and restores fresh ones on recovery", async () => {
  const sim = simulate([fresh("initial"), null, null, fresh("restored")]);
  try {
    await sim.advance(59_999);
    assert.equal(sim.calls, 3);
    assert.equal(sim.state.status, "fresh");
    await sim.advance(1);
    assert.equal(sim.state.status, "stale");
    assert.equal(sim.state.catalog, null);
    assert.equal(sim.state.products[0]?.sku, "initial");
    await sim.advance(2_000);
    assert.equal(sim.state.status, "fresh");
    assert.equal(sim.state.catalog.items[0].sku, "restored");
  } finally { sim.cleanup(); }
});

test("catalog never polls a hidden tab and resumes when visible again", async () => {
  const sim = simulate([fresh("initial"), fresh("resumed")]);
  try {
    await sim.advance(1);
    sim.doc.visibilityState = "hidden";
    sim.doc.emit("visibilitychange");
    await sim.advance(61_000);
    assert.equal(sim.calls, 1);
    assert.equal(sim.state.status, "stale");
    sim.doc.visibilityState = "visible";
    sim.doc.emit("visibilitychange");
    sim.win.emit("focus");
    await sim.advance(1);
    assert.equal(sim.calls, 2);
    assert.equal(sim.state.catalog.items[0].sku, "resumed");
  } finally { sim.cleanup(); }
});

test("a short refresh failure keeps the current unexpired catalog visible", async () => {
  const sim = simulate([fresh("existing"), null, fresh("new")]);
  try {
    await sim.advance(46_999);
    assert.equal(sim.calls, 2);
    assert.equal(sim.state.status, "fresh");
    assert.equal(sim.state.catalog.items[0].sku, "existing");
    await sim.advance(1);
    assert.equal(sim.calls, 3);
    assert.equal(sim.state.status, "fresh");
    assert.equal(sim.state.catalog.items[0].sku, "new");
  } finally { sim.cleanup(); }
});

test("several brief failures on initial load retry without displaying an error", async () => {
  const sim = simulate([null, null, null, fresh("restored")]);
  try {
    await sim.advance(749);
    assert.equal(sim.calls, 1);
    assert.equal(sim.state.status, "loading");
    await sim.advance(1);
    assert.equal(sim.calls, 2);
    await sim.advance(1_750);
    assert.equal(sim.calls, 3);
    await sim.advance(3_999);
    assert.equal(sim.state.status, "loading");
    assert.equal(sim.state.products.length, 0);
    await sim.advance(1);
    assert.equal(sim.calls, 4);
    assert.equal(sim.state.status, "fresh");
  } finally { sim.cleanup(); }
});

test("a persistent initial failure displays an error and recovers at the normal interval", async () => {
  const sim = simulate([null, null, null, null, fresh("restored")]);
  try {
    await sim.advance(6_500);
    assert.equal(sim.calls, 4);
    assert.equal(sim.state.status, "error");
    assert.equal(sim.state.catalog, null);
    await sim.advance(14_999);
    assert.equal(sim.calls, 4);
    await sim.advance(1);
    assert.equal(sim.calls, 5);
    assert.equal(sim.state.status, "fresh");
  } finally { sim.cleanup(); }
});

test("a slow initial outage does not wait through all short retries", async () => {
  const sim = simulate([8_000, null]);
  try {
    await sim.advance(8_749);
    assert.equal(sim.calls, 1);
    assert.equal(sim.state.status, "loading");
    await sim.advance(1);
    assert.equal(sim.calls, 2);
    assert.equal(sim.state.status, "error");
  } finally { sim.cleanup(); }
});

test("opening and refreshing catalog uses server time even when the visitor clock is ten minutes off", async () => {
  for (const wallSkew of [-600_000, 600_000]) {
    const sim = simulate([fresh("first"), fresh("second")], { wallSkew, dateOffset: 0 });
    try {
      await sim.advance(0);
      assert.equal(sim.state.status, "fresh");
      assert.equal(sim.state.catalog.items[0].sku, "first");
      await sim.advance(43_999);
      assert.equal(sim.calls, 1);
      await sim.advance(1);
      assert.equal(sim.calls, 2);
      assert.equal(sim.state.catalog.items[0].sku, "second");
    } finally { sim.cleanup(); }
  }
});

test("a stale refresh cannot prematurely erase a still-valid catalog", async () => {
  const stale = (now) => ({ mode: "live", catalog: {
    freshness: "stale", as_of: new Date(now - 90_000).toISOString(),
    valid_until: new Date(now - 30_000).toISOString(), items: []
  }, products: [] });
  const sim = simulate([fresh("still-valid"), stale, fresh("restored")]);
  try {
    await sim.advance(45_000);
    assert.equal(sim.state.catalog.items[0].sku, "still-valid");
    await sim.advance(2_000);
    assert.equal(sim.state.catalog.items[0].sku, "restored");
  } finally { sim.cleanup(); }
});

test("no prices are accepted without a response timestamp", async () => {
  const sim = simulate([fresh("first"), fresh("second")], { dateOffset: null });
  try {
    await sim.advance(6_500);
    assert.equal(sim.state.status, "error");
    assert.equal(sim.state.products.length, 0);
  } finally { sim.cleanup(); }
});
