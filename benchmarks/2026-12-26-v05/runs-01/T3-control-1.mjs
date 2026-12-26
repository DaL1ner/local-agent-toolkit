import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOrFetch } from "./subject.mjs";

function makeMockCache() {
  const calls = [];
  let getResult;
  let putResult;

  const cache = {
    get: (...args) => {
      calls.push({ name: "get", args });
      return getResult;
    },
    put: (...args) => {
      calls.push({ name: "put", args });
      return putResult;
    },
  };

  return {
    cache,
    calls,
    resolveGet: (value) => {
      getResult = Promise.resolve(value);
    },
    rejectGet: (error) => {
      getResult = Promise.reject(error);
    },
    resolvePut: (value) => {
      putResult = Promise.resolve(value);
    },
    rejectPut: (error) => {
      putResult = Promise.reject(error);
    },
  };
}

function makeMockFetcher() {
  const calls = [];
  let result;

  const fetcher = (...args) => {
    calls.push(args);
    return result;
  };

  return {
    fetcher,
    calls,
    resolve: (value) => {
      result = Promise.resolve(value);
    },
    reject: (error) => {
      result = Promise.reject(error);
    },
  };
}

test("returns cached value when cache.get resolves to null", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(null);
  resolvePut(undefined);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, null);
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.strictEqual(fetcherCalls.length, 0);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);
});

test("returns cached value when cache.get resolves to 0", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(0);
  resolvePut(undefined);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, 0);
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.strictEqual(fetcherCalls.length, 0);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);
});

test("returns cached value when cache.get resolves to a non-undefined value", async (t) => {
  const cachedValue = { id: 1 };
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(cachedValue);
  resolvePut(undefined);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, cachedValue);
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.strictEqual(fetcherCalls.length, 0);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);
});

test("fetches and stores value when cache.get resolves to undefined", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(undefined);
  resolvePut(undefined);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, undefined);
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", undefined] });
  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
});

test("fetches and stores null when fetcher resolves to null", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(undefined);
  resolvePut(undefined);
  fetcher.resolve(null);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, null);
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", null] });
  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
});

test("fetches and stores 0 when fetcher resolves to 0", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(undefined);
  resolvePut(undefined);
  fetcher.resolve(0);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, 0);
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", 0] });
  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
});

test("fetches and stores object value unchanged", async (t) => {
  const fetchedValue = { id: 42 };
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(undefined);
  resolvePut(undefined);
  fetcher.resolve(fetchedValue);

  const result = await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(result, fetchedValue);
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", fetchedValue] });
  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
});

test("awaits cache.get before calling fetcher", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  let resolveGet;
  let resolveFetch;
  let resolvePut;

  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });
  const fetchPromise = new Promise((resolve) => {
    resolveFetch = resolve;
  });
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });

  cache.get = (...args) => {
    calls.push({ name: "get", args });
    return getPromise;
  };
  cache.put = (...args) => {
    calls.push({ name: "put", args });
    return putPromise;
  };
  fetcher = (...args) => {
    fetcherCalls.push(args);
    return fetchPromise;
  };

  const promise = loadOrFetch("key", cache, fetcher);

  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.strictEqual(fetcherCalls.length, 0);

  resolveGet(undefined);
  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);

  resolveFetch("value");
  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(calls.filter((call) => call.name === "put").length, 1);
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", "value"] });

  resolvePut(undefined);
  const result = await promise;
  assert.strictEqual(result, "value");
});

test("awaits fetcher before calling cache.put", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  let resolveGet;
  let resolveFetch;
  let resolvePut;

  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });
  const fetchPromise = new Promise((resolve) => {
    resolveFetch = resolve;
  });
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });

  cache.get = (...args) => {
    calls.push({ name: "get", args });
    return getPromise;
  };
  cache.put = (...args) => {
    calls.push({ name: "put", args });
    return putPromise;
  };
  fetcher = (...args) => {
    fetcherCalls.push(args);
    return fetchPromise;
  };

  const promise = loadOrFetch("key", cache, fetcher);

  resolveGet(undefined);
  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);

  resolveFetch("value");
  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(calls.filter((call) => call.name === "put").length, 1);
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", "value"] });

  resolvePut(undefined);
  const result = await promise;
  assert.strictEqual(result, "value");
});

test("awaits cache.put before settling", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  let resolveGet;
  let resolveFetch;
  let resolvePut;

  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });
  const fetchPromise = new Promise((resolve) => {
    resolveFetch = resolve;
  });
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });

  cache.get = (...args) => {
    calls.push({ name: "get", args });
    return getPromise;
  };
  cache.put = (...args) => {
    calls.push({ name: "put", args });
    return putPromise;
  };
  fetcher = (...args) => {
    fetcherCalls.push(args);
    return fetchPromise;
  };

  const promise = loadOrFetch("key", cache, fetcher);

  resolveGet(undefined);
  resolveFetch("value");
  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(calls.filter((call) => call.name === "put").length, 1);
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", "value"] });

  let settled = false;
  promise.then(() => {
    settled = true;
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(settled, false);

  resolvePut(undefined);
  const result = await promise;
  assert.strictEqual(result, "value");
  assert.strictEqual(settled, true);
});

test("propagates cache.get rejection and does not call fetcher or put", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  const error = new Error("get failed");
  resolveGet(error);
  resolvePut(undefined);

  let caught;
  try {
    await loadOrFetch("key", cache, fetcher);
  } catch (err) {
    caught = err;
  }

  assert.strictEqual(caught, error);
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.strictEqual(fetcherCalls.length, 0);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);
});

test("propagates fetcher rejection and does not call cache.put", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  const error = new Error("fetch failed");
  resolveGet(undefined);
  resolvePut(undefined);
  fetcher.reject(error);

  let caught;
  try {
    await loadOrFetch("key", cache, fetcher);
  } catch (err) {
    caught = err;
  }

  assert.strictEqual(caught, error);
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
  assert.strictEqual(calls.filter((call) => call.name === "put").length, 0);
});

test("propagates cache.put rejection after fetcher succeeds", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  const error = new Error("put failed");
  resolveGet(undefined);
  resolvePut(error);
  fetcher.resolve("value");

  let caught;
  try {
    await loadOrFetch("key", cache, fetcher);
  } catch (err) {
    caught = err;
  }

  assert.strictEqual(caught, error);
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[0], { name: "get", args: ["key"] });
  assert.deepStrictEqual(calls[1], { name: "put", args: ["key", "value"] });
  assert.strictEqual(fetcherCalls.length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
});

test("does not pass extra arguments to cache.get, fetcher, or cache.put", async (t) => {
  const { cache, calls, resolveGet, resolvePut } = makeMockCache();
  const { fetcher, calls: fetcherCalls } = makeMockFetcher();

  resolveGet(undefined);
  resolvePut(undefined);
  fetcher.resolve("value");

  await loadOrFetch("key", cache, fetcher);

  assert.strictEqual(calls.length, 2);
  assert.strictEqual(calls[0].args.length, 1);
  assert.deepStrictEqual(calls[0].args, ["key"]);
  assert.strictEqual(calls[1].args.length, 2);
  assert.deepStrictEqual(calls[1].args, ["key", "value"]);
  assert.strictEqual(fetcherCalls.length, 1);
  assert.strictEqual(fetcherCalls[0].length, 1);
  assert.deepStrictEqual(fetcherCalls[0], ["key"]);
});
