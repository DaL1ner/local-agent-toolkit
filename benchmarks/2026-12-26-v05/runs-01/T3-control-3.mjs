import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOrFetch } from "./subject.mjs";

function createMockCache() {
  const calls = [];
  const getPromise = new Promise((resolve) => {
    calls.push(["get", null, null]);
    resolve = resolve;
  });
  const putPromise = new Promise((resolve) => {
    calls.push(["put", null, null]);
    resolve = resolve;
  });

  return {
    calls,
    get: (key, ...extra) => {
      calls[0] = ["get", key, extra];
      return getPromise;
    },
    put: (key, value, ...extra) => {
      calls[1] = ["put", key, value, extra];
      return putPromise;
    },
    resolveGet: (value) => getPromise.resolve(value),
    resolvePut: (value) => putPromise.resolve(value),
    rejectGet: (error) => getPromise.reject(error),
    rejectPut: (error) => putPromise.reject(error),
  };
}

function createMockFetcher() {
  const calls = [];
  const promise = new Promise((resolve) => {
    calls.push(["fetch", null, null]);
    resolve = resolve;
  });

  return {
    calls,
    fetch: (key, ...extra) => {
      calls[0] = ["fetch", key, extra];
      return promise;
    },
    resolve: (value) => promise.resolve(value),
    reject: (error) => promise.reject(error),
  };
}

function assertNoExtraArguments(args, expected) {
  assert.deepEqual(args, expected);
}

test("returns cached value when cache.get resolves to null", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);
  assert.equal(cache.calls.length, 1);

  cache.resolveGet(null);

  const result = await promise;

  assert.equal(result, null);
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);
  assert.equal(cache.calls.length, 1);
});

test("returns cached value when cache.get resolves to 0", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);

  cache.resolveGet(0);

  const result = await promise;

  assert.equal(result, 0);
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);
  assert.equal(cache.calls.length, 1);
});

test("returns cached value when cache.get resolves to a non-undefined value", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const cached = { value: 1 };

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);

  cache.resolveGet(cached);

  const result = await promise;

  assert.equal(result, cached);
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);
  assert.equal(cache.calls.length, 1);
});

test("fetches and stores value when cache.get resolves to undefined", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const fetched = { value: 2 };

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);

  cache.resolveGet(undefined);

  await Promise.resolve();
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.equal(cache.calls.length, 1);

  fetcher.resolve(fetched);

  await Promise.resolve();
  assert.deepEqual(cache.calls[1], ["put", key, fetched, []]);

  const result = await promise;

  assert.equal(result, fetched);
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.deepEqual(cache.calls[1], ["put", key, fetched, []]);
});

test("fetches and stores null when fetcher resolves to null", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  cache.resolveGet(undefined);

  await Promise.resolve();
  fetcher.resolve(null);

  await Promise.resolve();
  assert.deepEqual(cache.calls[1], ["put", key, null, []]);

  const result = await promise;

  assert.equal(result, null);
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.deepEqual(cache.calls[1], ["put", key, null, []]);
});

test("fetches and stores 0 when fetcher resolves to 0", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  cache.resolveGet(undefined);

  await Promise.resolve();
  fetcher.resolve(0);

  await Promise.resolve();
  assert.deepEqual(cache.calls[1], ["put", key, 0, []]);

  const result = await promise;

  assert.equal(result, 0);
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.deepEqual(cache.calls[1], ["put", key, 0, []]);
});

test("propagates cache.get rejection and does not call fetcher or put", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const error = new Error("get failed");

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);

  cache.rejectGet(error);

  await assert.rejects(promise, (actual) => actual === error);

  assert.equal(fetcher.calls.length, 0);
  assert.equal(cache.calls.length, 1);
});

test("propagates fetcher rejection and does not call put", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const error = new Error("fetch failed");

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  cache.resolveGet(undefined);

  await Promise.resolve();
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.equal(cache.calls.length, 1);

  fetcher.reject(error);

  await assert.rejects(promise, (actual) => actual === error);

  assert.equal(cache.calls.length, 1);
});

test("propagates cache.put rejection and does not return a value", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const fetched = { value: 3 };
  const error = new Error("put failed");

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  cache.resolveGet(undefined);

  await Promise.resolve();
  fetcher.resolve(fetched);

  await Promise.resolve();
  assert.deepEqual(cache.calls[1], ["put", key, fetched, []]);

  cache.rejectPut(error);

  await assert.rejects(promise, (actual) => actual === error);

  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.deepEqual(cache.calls[1], ["put", key, fetched, []]);
});

test("awaits cache.get before calling fetcher", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(cache.calls[0], ["get", key, []]);
  assert.equal(fetcher.calls.length, 0);

  cache.resolveGet(undefined);

  await Promise.resolve();
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
});

test("awaits fetcher before calling cache.put", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const fetched = { value: 4 };

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  cache.resolveGet(undefined);

  await Promise.resolve();
  assert.deepEqual(fetcher.calls[0], ["fetch", key, []]);
  assert.equal(cache.calls.length, 1);

  fetcher.resolve(fetched);

  await Promise.resolve();
  assert.deepEqual(cache.calls[1], ["put", key, fetched, []]);
});

test("awaits cache.put before final settlement", async () => {
  const cache = createMockCache();
  const fetcher = createMockFetcher();
  const key = "key";
  const fetched = { value: 5 };

  const promise = loadOrFetch(key, cache, fetcher);

  await Promise.resolve();
  cache.resolveGet(undefined);

  await Promise.resolve();
  fetcher.resolve(fetched);

  await Promise.resolve();
  assert.deepEqual(cache.calls[1], ["put", key, fetched, []]);

  const result = await promise;

  assert.equal(result, fetched);
});
