import { test } from "node:test";
import assert from "node:assert/strict";
import { saveOnce } from "./subject.mjs";

test("saveOnce puts once and returns true when key is absent", async () => {
  const getCalls = [];
  const putCalls = [];
  const order = [];

  const store = {
    get: async (key) => {
      getCalls.push(key);
      order.push(["get", key]);
      return undefined;
    },
    put: async (key, value) => {
      putCalls.push([key, value]);
      order.push(["put", key, value]);
    },
  };

  const result = await saveOnce("key", "value", store);

  assert.equal(result, true);
  assert.deepEqual(getCalls, ["key"]);
  assert.deepEqual(putCalls, [["key", "value"]]);
  assert.deepEqual(order, [
    ["get", "key"],
    ["put", "key", "value"],
  ]);
});

test("saveOnce returns false and does not put when get returns 0", async () => {
  const getCalls = [];
  const putCalls = [];
  const order = [];

  const store = {
    get: async (key) => {
      getCalls.push(key);
      order.push(["get", key]);
      return 0;
    },
    put: async (key, value) => {
      putCalls.push([key, value]);
      order.push(["put", key, value]);
    },
  };

  const result = await saveOnce("key", "value", store);

  assert.equal(result, false);
  assert.deepEqual(getCalls, ["key"]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(order, [["get", "key"]]);
});

test("saveOnce returns false and does not put when get returns null", async () => {
  const getCalls = [];
  const putCalls = [];
  const order = [];

  const store = {
    get: async (key) => {
      getCalls.push(key);
      order.push(["get", key]);
      return null;
    },
    put: async (key, value) => {
      putCalls.push([key, value]);
      order.push(["put", key, value]);
    },
  };

  const result = await saveOnce("key", "value", store);

  assert.equal(result, false);
  assert.deepEqual(getCalls, ["key"]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(order, [["get", "key"]]);
});

test("saveOnce propagates get rejection and never puts", async () => {
  const getCalls = [];
  const putCalls = [];
  const order = [];

  const store = {
    get: async (key) => {
      getCalls.push(key);
      order.push(["get", key]);
      throw new Error("get failed");
    },
    put: async (key, value) => {
      putCalls.push([key, value]);
      order.push(["put", key, value]);
    },
  };

  await assert.rejects(
    saveOnce("key", "value", store),
    assert.match(/get failed/)
  );

  assert.deepEqual(getCalls, ["key"]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(order, [["get", "key"]]);
});

test("saveOnce propagates put rejection after get returns undefined", async () => {
  const getCalls = [];
  const putCalls = [];
  const order = [];

  const store = {
    get: async (key) => {
      getCalls.push(key);
      order.push(["get", key]);
      return undefined;
    },
    put: async (key, value) => {
      putCalls.push([key, value]);
      order.push(["put", key, value]);
      throw new Error("put failed");
    },
  };

  await assert.rejects(
    saveOnce("key", "value", store),
    assert.match(/put failed/)
  );

  assert.deepEqual(getCalls, ["key"]);
  assert.deepEqual(putCalls, [["key", "value"]]);
  assert.deepEqual(order, [
    ["get", "key"],
    ["put", "key", "value"],
  ]);
});
