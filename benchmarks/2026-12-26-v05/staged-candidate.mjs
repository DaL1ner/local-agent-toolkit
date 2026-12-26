import { test } from "node:test";
import assert from "node:assert/strict";
import { saveOnce } from "./subject.mjs";

function makeStore({ getImpl, putImpl }) {
  const getCalls = [];
  const putCalls = [];
  const callLog = [];

  const store = {
    async get(key) {
      getCalls.push([key]);
      callLog.push({ method: "get", args: [key] });
      return getImpl(key);
    },
    async put(key, value) {
      putCalls.push([key, value]);
      callLog.push({ method: "put", args: [key, value] });
      return putImpl(key, value);
    },
  };

  return { store, getCalls, putCalls, callLog };
}

test("saveOnce saves when get returns undefined", async () => {
  const key = "key-1";
  const value = "value-1";

  const { store, getCalls, putCalls, callLog } = makeStore({
    getImpl: async () => undefined,
    putImpl: async () => undefined,
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, [[key, value]]);
  assert.deepEqual(callLog, [
    { method: "get", args: [key] },
    { method: "put", args: [key, value] },
  ]);
});

test("saveOnce does not save when get returns 0", async () => {
  const key = "key-2";
  const value = "value-2";

  const { store, getCalls, putCalls, callLog } = makeStore({
    getImpl: async () => 0,
    putImpl: async () => {
      throw new Error("put should not be called");
    },
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(callLog, [{ method: "get", args: [key] }]);
});

test("saveOnce does not save when get returns null", async () => {
  const key = "key-3";
  const value = "value-3";

  const { store, getCalls, putCalls, callLog } = makeStore({
    getImpl: async () => null,
    putImpl: async () => {
      throw new Error("put should not be called");
    },
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(callLog, [{ method: "get", args: [key] }]);
});

test("saveOnce propagates get rejection and never calls put", async () => {
  const key = "key-4";
  const value = "value-4";

  const { store, getCalls, putCalls, callLog } = makeStore({
    getImpl: async () => {
      throw new Error("get failed");
    },
    putImpl: async () => {
      throw new Error("put should not be called");
    },
  });

  await assert.rejects(
    saveOnce(key, value, store),
    assert.match(/get failed/)
  );

  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(callLog, [{ method: "get", args: [key] }]);
});

test("saveOnce propagates put rejection", async () => {
  const key = "key-5";
  const value = "value-5";

  const { store, getCalls, putCalls, callLog } = makeStore({
    getImpl: async () => undefined,
    putImpl: async () => {
      throw new Error("put failed");
    },
  });

  await assert.rejects(
    saveOnce(key, value, store),
    assert.match(/put failed/)
  );

  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, [[key, value]]);
  assert.deepEqual(callLog, [
    { method: "get", args: [key] },
    { method: "put", args: [key, value] },
  ]);
});
