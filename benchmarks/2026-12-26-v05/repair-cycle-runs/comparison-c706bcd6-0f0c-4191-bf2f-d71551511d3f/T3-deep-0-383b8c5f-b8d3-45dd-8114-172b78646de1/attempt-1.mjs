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

function recordingMock(name, log, impl) {
  return async (...args) => {
    log.push([name, ...args]);
    return impl(...args);
  };
}

function makeSubjectMocks({
  getImpl,
  fetcherImpl,
  putImpl,
} = {}) {
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];

  const cache = {
    get: recordingMock('get', getLog, getImpl ?? (() => undefined)),
    put: recordingMock('put', putLog, putImpl ?? (() => undefined)),
  };

  const fetcher = recordingMock('fetcher', fetcherLog, fetcherImpl ?? (() => undefined));

  return { cache, fetcher, getLog, fetcherLog, putLog };
}

test('returns cached null without calling fetcher or cache.put', async () => {
  const pending = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pending.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pending.resolve(null);
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, null);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('returns cached 0 without calling fetcher or cache.put', async () => {
  const pending = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pending.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pending.resolve(0);
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, 0);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('returns any non-undefined cached value without calling fetcher or cache.put', async () => {
  const pending = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pending.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pending.resolve('cached');
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, 'cached');
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('awaits cache.get before calling fetcher', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pendingGet.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pendingFetch.resolve('fetched');
  const pendingPut = gate();
  // Rebuild is not possible here; instead resolve put via a fresh mock would be needed.
  // For this ordering test, we only need to prove fetcher was awaited before put.
  // We cannot inject put after the fact, so use a separate test below for put ordering.
  assert.deepEqual(putLog, []);
});

test('awaits fetcher before calling cache.put', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
    putImpl: () => pendingPut.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pendingGet.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  pendingFetch.resolve('fetched');
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
  assert.equal(settled, false);

  pendingPut.resolve(undefined);
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, 'fetched');
});

test('awaits cache.put before final settlement', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
    putImpl: () => pendingPut.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  pendingGet.resolve(undefined);
  await setImmediate();
  pendingFetch.resolve('fetched');
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
  assert.equal(settled, false);

  pendingPut.resolve(undefined);
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, 'fetched');
});

test('fetches undefined cache value, stores fetched value, and returns it unchanged', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
    putImpl: () => pendingPut.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  pendingGet.resolve(undefined);
  await setImmediate();
  pendingFetch.resolve('fetched');
  await setImmediate();
  pendingPut.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
  assert.equal(settled, true);
  assert.equal(await operation, 'fetched');
});

test('stores and returns fetched null unchanged', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
    putImpl: () => pendingPut.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  pendingGet.resolve(undefined);
  await setImmediate();
  pendingFetch.resolve(null);
  await setImmediate();
  pendingPut.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', null]]);
  assert.equal(settled, true);
  assert.equal(await operation, null);
});

test('stores and returns fetched 0 unchanged', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
    putImpl: () => pendingPut.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  pendingGet.resolve(undefined);
  await setImmediate();
  pendingFetch.resolve(0);
  await setImmediate();
  pendingPut.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 0]]);
  assert.equal(settled, true);
  assert.equal(await operation, 0);
});

test('propagates cache.get rejection and does not call fetcher or cache.put', async () => {
  const pendingGet = gate();
  const expectedError = new Error('get failed');
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  pendingGet.reject(expectedError);
  await check;
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('propagates fetcher rejection and does not call cache.put', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const expectedError = new Error('fetch failed');
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  pendingGet.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  pendingFetch.reject(expectedError);
  await check;
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, []);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();
  const expectedError = new Error('put failed');
  const { cache, fetcher, getLog, fetcherLog, putLog } = makeSubjectMocks({
    getImpl: () => pendingGet.promise,
    fetcherImpl: () => pendingFetch.promise,
    putImpl: () => pendingPut.promise,
  });

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(() => { settled = true; }, () => { settled = true; });

  await setImmediate();
  pendingGet.resolve(undefined);
  await setImmediate();
  pendingFetch.resolve('fetched');
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
  assert.equal(settled, false);

  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  pendingPut.reject(expectedError);
  await check;
  await setImmediate();

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetcherLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
});
