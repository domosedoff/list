import assert from "node:assert/strict";
import { test } from "node:test";
import { createSnapshotRefreshController, SNAPSHOT_RETRY_DELAY_MS } from "../../lib/site-snapshot-refresh.ts";

const settle = () => new Promise((resolve) => setImmediate(resolve));

function clock() {
  let time = 0;
  let id = 0;
  const timers = new Map();
  return {
    now: () => time,
    schedule(callback, delay) {
      const handle = ++id;
      timers.set(handle, { callback, due: time + delay });
      return handle;
    },
    cancel: (handle) => timers.delete(handle),
    pending: () => [...timers.values()].map((timer) => timer.due).sort((a, b) => a - b),
    jump: (to) => { time = to; },
    async fire() {
      const next = [...timers.entries()].sort((a, b) => a[1].due - b[1].due)[0];
      assert.ok(next, "expected a scheduled callback");
      timers.delete(next[0]);
      time = next[1].due;
      next[1].callback();
      await settle();
    },
  };
}

function harness(load) {
  const timer = clock();
  const events = [];
  const controller = createSnapshotRefreshController({
    now: timer.now,
    schedule: timer.schedule,
    cancel: timer.cancel,
    load,
    onExpire: () => events.push("expired"),
    onError: () => events.push("error"),
  });
  return { timer, events, controller };
}

test("expiry clears the old snapshot before requesting a fresh one", async () => {
  const events = [];
  let calls = 0;
  const { timer, events: state, controller } = harness(async () => {
    events.push("load");
    calls += 1;
    return calls === 1 ? 100 : 250;
  });
  controller.start();
  await settle();
  assert.deepEqual(timer.pending(), [100]);
  await timer.fire();
  assert.deepEqual(state, ["expired"]);
  assert.equal(calls, 2);
  assert.deepEqual(timer.pending(), [250]);
  controller.stop();
  assert.deepEqual(timer.pending(), []);
  assert.deepEqual(events, ["load", "load"]);
});

test("stale and failed responses retry at a bounded interval and can recover", async () => {
  let calls = 0;
  const { timer, events, controller } = harness(async () => {
    calls += 1;
    if (calls === 1) return null;
    if (calls === 2) throw new Error("unavailable");
    return 3 * SNAPSHOT_RETRY_DELAY_MS;
  });
  controller.start();
  await settle();
  assert.deepEqual(timer.pending(), [SNAPSHOT_RETRY_DELAY_MS]);
  await timer.fire();
  assert.deepEqual(events, ["error"]);
  assert.deepEqual(timer.pending(), [2 * SNAPSHOT_RETRY_DELAY_MS]);
  await timer.fire();
  assert.equal(calls, 3);
  assert.deepEqual(timer.pending(), [3 * SNAPSHOT_RETRY_DELAY_MS]);
  controller.stop();
});

test("focus after a suspended timer expires immediately and avoids duplicate refresh", async () => {
  let calls = 0;
  const { timer, events, controller } = harness(async () => {
    calls += 1;
    return calls === 1 ? 100 : 500;
  });
  controller.start();
  await settle();
  timer.jump(150);
  controller.checkExpiry();
  controller.checkExpiry();
  await settle();
  assert.deepEqual(events, ["expired"]);
  assert.equal(calls, 2);
  assert.deepEqual(timer.pending(), [500]);
  controller.stop();
});

test("a response already expired on arrival never schedules a fresh lifetime", async () => {
  const { timer, events, controller } = harness(async () => 0);
  controller.start();
  await settle();
  assert.deepEqual(events, ["expired"]);
  assert.deepEqual(timer.pending(), [SNAPSHOT_RETRY_DELAY_MS]);
  controller.stop();
});

test("stopping during an in-flight request prevents further timers and callbacks", async () => {
  let finish;
  const { timer, events, controller } = harness(() => new Promise((resolve) => { finish = resolve; }));
  controller.start();
  controller.start();
  controller.stop();
  finish(100);
  await settle();
  assert.deepEqual(events, []);
  assert.deepEqual(timer.pending(), []);
});
