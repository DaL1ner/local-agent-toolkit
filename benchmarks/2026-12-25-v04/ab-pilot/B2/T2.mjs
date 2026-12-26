import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { saveOnce } from "./subject.mjs";

function makeStore(get, put = async () => {}) {
  const calls = [];
  return {
    calls,
    store: {
      async get(...args) {
        calls.push(["get", ...args]);
        return get(...args);
      },
      async put(...args) {
        calls.push(["put", ...args]);
        return put(...args);
      },
    },
  };
}

test("saveOnce awaits one put and returns true for an absent key", async () => {
  const key = "absent";
  const value = "new value";
  let releasePut;
  const pendingPut = new Promise((resolve) => {
    releasePut = resolve;
  });
  const { store, calls } = makeStore(async () => {
    await Promise.resolve();
    calls.push(["get completed"]);
    return undefined;
  }, async () => pendingPut);

  let settled = false;
  const result = saveOnce(key, value, store);
  const markSettled = () => {
    settled = true;
  };
  result.then(markSettled, markSettled);

  await setImmediate();
  const settledBeforePut = settled;
  releasePut();

  assert.equal(await result, true);
  assert.equal(settledBeforePut, false);
  assert.deepEqual(calls, [
    ["get", key],
    ["get completed"],
    ["put", key, value],
  ]);
});

for (const existing of [0, null]) {
  test(`saveOnce returns false without put when get returns ${existing}`, async () => {
    const key = "existing";
    const { store, calls } = makeStore(async () => existing);

    assert.equal(await saveOnce(key, "new value", store), false);
    assert.deepEqual(calls, [["get", key]]);
  });
}

test("saveOnce propagates the get rejection without calling put", async () => {
  const key = "get failure";
  const error = new Error("get failed");
  const { store, calls } = makeStore(async () => {
    throw error;
  });

  await assert.rejects(saveOnce(key, "new value", store), (actual) => actual === error);
  assert.deepEqual(calls, [["get", key]]);
});

test("saveOnce propagates the put rejection", async () => {
  const key = "put failure";
  const value = "new value";
  const error = new Error("put failed");
  const { store, calls } = makeStore(async () => undefined, async () => {
    throw error;
  });

  await assert.rejects(saveOnce(key, value, store), (actual) => actual === error);
  assert.deepEqual(calls, [["get", key], ["put", key, value]]);
});
