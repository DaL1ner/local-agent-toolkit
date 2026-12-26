import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

function gate() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function recordingMock(name, fn, log) {
  return async (...args) => {
    log.push([name, ...args]);
    return fn(...args);
  };
}

function makeCacheMock(getImpl, putImpl) {
  const log = [];
  const cache = {
    get: recordingMock('cache.get', getImpl, log),
    put: recordingMock('cache.put', putImpl, log),
  };
  return { cache, log };
}

function makeFetcherMock(fetchImpl) {
  const log = [];
  const fetcher = recordingMock('fetcher', fetchImpl, log);
  return { fetcher, log };
}

test('returns cached null without calling fetcher or cache.put', async () => {
  const key = 'k1';
  const getGate = gate();
  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async () => {
      throw new Error('cache.put should not be called');
    },
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async () => {
    throw new Error('fetcher should not be called');
  });

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.equal(operation, operation);
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(null);
  assert.equal(await operation, null);
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);
});

test('returns cached 0 without calling fetcher or cache.put', async () => {
  const key = 'k2';
  const getGate = gate();
  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async () => {
      throw new Error('cache.put should not be called');
    },
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async () => {
    throw new Error('fetcher should not be called');
  });

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(0);
  assert.equal(await operation, 0);
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);
});

test('returns cached object without calling fetcher or cache.put', async () => {
  const key = 'k3';
  const cached = { value: 1 };
  const getGate = gate();
  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async () => {
      throw new Error('cache.put should not be called');
    },
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async () => {
    throw new Error('fetcher should not be called');
  });

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(cached);
  assert.equal(await operation, cached);
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);
});

test('fetches and stores null when cache.get returns undefined', async () => {
  const key = 'k4';
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async (k, v) => putGate.promise,
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async (k) => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  fetchGate.resolve(null);
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, null],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  putGate.resolve(undefined);
  assert.equal(await operation, null);
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, null],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
});

test('fetches and stores 0 when cache.get returns undefined', async () => {
  const key = 'k5';
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async (k, v) => putGate.promise,
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async (k) => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  fetchGate.resolve(0);
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, 0],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  putGate.resolve(undefined);
  assert.equal(await operation, 0);
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, 0],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
});

test('fetches and stores object when cache.get returns undefined', async () => {
  const key = 'k6';
  const fetched = { value: 2 };
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async (k, v) => putGate.promise,
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async (k) => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  fetchGate.resolve(fetched);
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, fetched],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  putGate.resolve(undefined);
  assert.equal(await operation, fetched);
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, fetched],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
});

test('propagates cache.get rejection and does not call fetcher or cache.put', async () => {
  const key = 'k7';
  const expectedError = new Error('get failed');
  const getGate = gate();

  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async () => {
      throw new Error('cache.put should not be called');
    },
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async () => {
    throw new Error('fetcher should not be called');
  });

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);
});

test('propagates fetcher rejection and does not call cache.put', async () => {
  const key = 'k8';
  const expectedError = new Error('fetch failed');
  const getGate = gate();
  const fetchGate = gate();

  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async () => {
      throw new Error('cache.put should not be called');
    },
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async (k) => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  fetchGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const key = 'k9';
  const expectedError = new Error('put failed');
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const { cache, log } = makeCacheMock(
    async (k) => getGate.promise,
    async (k, v) => putGate.promise,
  );
  const { fetcher, fetcherLog } = makeFetcherMock(async (k) => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, []);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  fetchGate.resolve('fetched');
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, 'fetched'],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);

  putGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [
    ['cache.get', key],
    ['cache.put', key, 'fetched'],
  ]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
});
