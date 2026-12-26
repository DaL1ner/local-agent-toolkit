import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadOrFetch } from './subject.mjs';
import { setImmediate } from 'node:timers/promises';

function makeMock(fn) {
  const calls = [];
  const mock = (...args) => {
    calls.push(args);
    return fn(...args);
  };
  mock.calls = calls;
  return mock;
}

function assertExactCalls(calls, expected) {
  assert.equal(calls.length, expected.length, 'call count mismatch');
  for (let i = 0; i < expected.length; i++) {
    assert.deepEqual(calls[i], expected[i], `call ${i + 1} arguments mismatch`);
  }
}

test('returns cached null without calling fetcher or put', async () => {
  const key = 'k';
  let getResolver;
  const getPromise = new Promise((resolve) => (getResolver = resolve));

  const cache = {
    get: makeMock(() => getPromise),
    put: makeMock(() => Promise.reject(new Error('put should not be called'))),
  };
  const fetcher = makeMock(() => Promise.reject(new Error('fetcher should not be called')));

  const p = loadOrFetch(key, cache, fetcher);
  await setImmediate();

  assert.equal(p.constructor.name, 'Promise');
  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);

  getResolver(null);
  const result = await p;

  assert.equal(result, null);
  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);
});

test('returns cached 0 without calling fetcher or put', async () => {
  const key = 'k';
  let getResolver;
  const getPromise = new Promise((resolve) => (getResolver = resolve));

  const cache = {
    get: makeMock(() => getPromise),
    put: makeMock(() => Promise.reject(new Error('put should not be called'))),
  };
  const fetcher = makeMock(() => Promise.reject(new Error('fetcher should not be called')));

  const p = loadOrFetch(key, cache, fetcher);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);

  getResolver(0);
  const result = await p;

  assert.equal(result, 0);
  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);
});

test('fetches and stores undefined cache miss with null fetched value', async () => {
  const key = 'k';
  let getResolver;
  let fetcherResolver;
  let putResolver;

  const getPromise = new Promise((resolve) => (getResolver = resolve));
  const fetcherPromise = new Promise((resolve) => (fetcherResolver = resolve));
  const putPromise = new Promise((resolve) => (putResolver = resolve));

  const cache = {
    get: makeMock(() => getPromise),
    put: makeMock(() => putPromise),
  };
  const fetcher = makeMock(() => fetcherPromise);

  const p = loadOrFetch(key, cache, fetcher);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);

  getResolver(undefined);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, []);

  fetcherResolver(null);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, [[key, null]]);

  putResolver(undefined);
  const result = await p;

  assert.equal(result, null);
  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, [[key, null]]);
});

test('fetches and stores undefined cache miss with 0 fetched value', async () => {
  const key = 'k';
  let getResolver;
  let fetcherResolver;
  let putResolver;

  const getPromise = new Promise((resolve) => (getResolver = resolve));
  const fetcherPromise = new Promise((resolve) => (fetcherResolver = resolve));
  const putPromise = new Promise((resolve) => (putResolver = resolve));

  const cache = {
    get: makeMock(() => getPromise),
    put: makeMock(() => putPromise),
  };
  const fetcher = makeMock(() => fetcherPromise);

  const p = loadOrFetch(key, cache, fetcher);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);

  getResolver(undefined);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, []);

  fetcherResolver(0);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, [[key, 0]]);

  putResolver(undefined);
  const result = await p;

  assert.equal(result, 0);
  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, [[key, 0]]);
});

test('propagates get rejection and does not call fetcher or put', async () => {
  const key = 'k';
  const error = new Error('get failed');

  const cache = {
    get: makeMock(() => Promise.reject(error)),
    put: makeMock(() => Promise.reject(new Error('put should not be called'))),
  };
  const fetcher = makeMock(() => Promise.reject(new Error('fetcher should not be called')));

  await assert.rejects(() => loadOrFetch(key, cache, fetcher), (actual) => actual === error);

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);
});

test('propagates fetcher rejection and does not call put', async () => {
  const key = 'k';
  let getResolver;
  const error = new Error('fetcher failed');

  const getPromise = new Promise((resolve) => (getResolver = resolve));

  const cache = {
    get: makeMock(() => getPromise),
    put: makeMock(() => Promise.reject(new Error('put should not be called'))),
  };
  const fetcher = makeMock(() => Promise.reject(error));

  const p = loadOrFetch(key, cache, fetcher);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);

  getResolver(undefined);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, []);

  await assert.rejects(() => p, (actual) => actual === error);

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, []);
});

test('propagates put rejection and does not return a value', async () => {
  const key = 'k';
  let getResolver;
  let fetcherResolver;
  const error = new Error('put failed');

  const getPromise = new Promise((resolve) => (getResolver = resolve));
  const fetcherPromise = new Promise((resolve) => (fetcherResolver = resolve));

  const cache = {
    get: makeMock(() => getPromise),
    put: makeMock(() => Promise.reject(error)),
  };
  const fetcher = makeMock(() => fetcherPromise);

  const p = loadOrFetch(key, cache, fetcher);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, []);
  assertExactCalls(cache.put.calls, []);

  getResolver(undefined);
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, []);

  fetcherResolver('value');
  await setImmediate();

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, [[key, 'value']]);

  await assert.rejects(() => p, (actual) => actual === error);

  assertExactCalls(cache.get.calls, [[key]]);
  assertExactCalls(fetcher.calls, [[key]]);
  assertExactCalls(cache.put.calls, [[key, 'value']]);
});
