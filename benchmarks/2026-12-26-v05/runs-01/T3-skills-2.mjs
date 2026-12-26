import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadOrFetch } from './subject.mjs';
import { setTimeout as delay } from 'node:timers/promises';

function makeMock(fn) {
  const calls = [];
  const mock = async (...args) => {
    calls.push(args);
    return fn(args);
  };
  mock.calls = calls;
  return mock;
}

function assertExactCalls(calls, expected) {
  assert.equal(calls.length, expected.length, 'call count mismatch');
  for (let i = 0; i < expected.length; i++) {
    assert.deepEqual(calls[i], expected[i], `call ${i} mismatch`);
  }
}

test('returns cached value when cache.get returns a non-undefined value', async () => {
  const key = 'k1';
  const cacheGet = makeMock(() => 'cached');
  const fetcher = makeMock(() => 'should-not-fetch');
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'cached');
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cachePut.calls, []);
});

test('returns null when cache.get returns null', async () => {
  const key = 'k2';
  const cacheGet = makeMock(() => null);
  const fetcher = makeMock(() => 'should-not-fetch');
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cachePut.calls, []);
});

test('returns 0 when cache.get returns 0', async () => {
  const key = 'k3';
  const cacheGet = makeMock(() => 0);
  const fetcher = makeMock(() => 'should-not-fetch');
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cachePut.calls, []);
});

test('fetches and stores when cache.get returns undefined', async () => {
  const key = 'k4';
  const cacheGet = makeMock(() => undefined);
  const fetcher = makeMock(() => 'fetched');
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'fetched');
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, 'fetched']]);
});

test('fetches and stores null when fetcher returns null', async () => {
  const key = 'k5';
  const cacheGet = makeMock(() => undefined);
  const fetcher = makeMock(() => null);
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, null]]);
});

test('fetches and stores 0 when fetcher returns 0', async () => {
  const key = 'k6';
  const cacheGet = makeMock(() => undefined);
  const fetcher = makeMock(() => 0);
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, 0]]);
});

test('awaits cache.get before calling fetcher', async () => {
  const key = 'k7';
  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });
  const cacheGet = makeMock(() => getPromise);
  const fetcher = makeMock(() => 'fetched');
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const resultPromise = loadOrFetch(key, cache, fetcher);
  await delay(0);

  assert.equal(cacheGet.calls.length, 1);
  assert.equal(fetcher.calls.length, 0);
  assert.equal(cachePut.calls.length, 0);

  resolveGet(undefined);
  const result = await resultPromise;

  assert.equal(result, 'fetched');
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, 'fetched']]);
});

test('awaits fetcher before calling cache.put', async () => {
  const key = 'k8';
  const cacheGet = makeMock(() => undefined);
  let resolveFetch;
  const fetchPromise = new Promise((resolve) => {
    resolveFetch = resolve;
  });
  const fetcher = makeMock(() => fetchPromise);
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  const resultPromise = loadOrFetch(key, cache, fetcher);
  await delay(0);

  assert.equal(cacheGet.calls.length, 1);
  assert.equal(fetcher.calls.length, 1);
  assert.equal(cachePut.calls.length, 0);

  resolveFetch('fetched');
  const result = await resultPromise;

  assert.equal(result, 'fetched');
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, 'fetched']]);
});

test('awaits cache.put before final settlement', async () => {
  const key = 'k9';
  const cacheGet = makeMock(() => undefined);
  const fetcher = makeMock(() => 'fetched');
  let resolvePut;
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });
  const cachePut = makeMock(() => putPromise);
  const cache = { get: cacheGet, put: cachePut };

  const resultPromise = loadOrFetch(key, cache, fetcher);
  await delay(0);

  assert.equal(cacheGet.calls.length, 1);
  assert.equal(fetcher.calls.length, 1);
  assert.equal(cachePut.calls.length, 1);

  resolvePut();
  const result = await resultPromise;

  assert.equal(result, 'fetched');
  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, 'fetched']]);
});

test('propagates cache.get rejection and does not call fetcher or cache.put', async () => {
  const key = 'k10';
  const expectedError = new Error('get failed');
  const cacheGet = makeMock(() => Promise.reject(expectedError));
  const fetcher = makeMock(() => 'should-not-fetch');
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  await assert.rejects(
    () => loadOrFetch(key, cache, fetcher),
    (actual) => actual === expectedError
  );

  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cachePut.calls, []);
});

test('propagates fetcher rejection and does not call cache.put', async () => {
  const key = 'k11';
  const expectedError = new Error('fetch failed');
  const cacheGet = makeMock(() => undefined);
  const fetcher = makeMock(() => Promise.reject(expectedError));
  const cachePut = makeMock(() => undefined);
  const cache = { get: cacheGet, put: cachePut };

  await assert.rejects(
    () => loadOrFetch(key, cache, fetcher),
    (actual) => actual === expectedError
  );

  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, []);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const key = 'k12';
  const expectedError = new Error('put failed');
  const cacheGet = makeMock(() => undefined);
  const fetcher = makeMock(() => 'fetched');
  const cachePut = makeMock(() => Promise.reject(expectedError));
  const cache = { get: cacheGet, put: cachePut };

  await assert.rejects(
    () => loadOrFetch(key, cache, fetcher),
    (actual) => actual === expectedError
  );

  assertExactCalls(cacheGet.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cachePut.calls, [[key, 'fetched']]);
});
