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
  return function (...args) {
    log.push([name, ...args]);
    return impl(...args);
  };
}

function trackSettlement(operation) {
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );
  return () => settled;
}

test('returns cached non-undefined value without calling fetcher or cache.put', async () => {
  const key = 'key-1';
  const log = [];
  const cache = {
    get: recordingMock('cache.get', log, () => Promise.resolve('cached')),
    put: recordingMock('cache.put', log, () => Promise.resolve())
  };
  const fetcher = recordingMock('fetcher', log, () => Promise.resolve('should-not-fetch'));

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'cached');
  assert.deepEqual(log, [['cache.get', key]]);
});

test('returns cached null without calling fetcher or cache.put', async () => {
  const key = 'key-2';
  const log = [];
  const cache = {
    get: recordingMock('cache.get', log, () => Promise.resolve(null)),
    put: recordingMock('cache.put', log, () => Promise.resolve())
  };
  const fetcher = recordingMock('fetcher', log, () => Promise.resolve('should-not-fetch'));

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [['cache.get', key]]);
});

test('returns cached 0 without calling fetcher or cache.put', async () => {
  const key = 'key-3';
  const log = [];
  const cache = {
    get: recordingMock('cache.get', log, () => Promise.resolve(0)),
    put: recordingMock('cache.put', log, () => Promise.resolve())
  };
  const fetcher = recordingMock('fetcher', log, () => Promise.resolve('should-not-fetch'));

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [['cache.get', key]]);
});

test('fetches and stores undefined cache miss with awaited stage order', async () => {
  const key = 'key-4';
  const log = [];
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', log, () => getGate.promise),
    put: recordingMock('cache.put', log, () => putGate.promise)
  };
  const fetcher = recordingMock('fetcher', log, () => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(operation);

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.equal(isSettled(), false);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key], ['fetcher', key]]);
  assert.equal(isSettled(), false);

  fetchGate.resolve('fetched');
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, 'fetched']
  ]);
  assert.equal(isSettled(), false);

  putGate.resolve('put-return-ignored');
  const result = await operation;

  assert.equal(result, 'fetched');
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, 'fetched']
  ]);
});

test('fetches and stores null fetched value with awaited stage order', async () => {
  const key = 'key-5';
  const log = [];
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', log, () => getGate.promise),
    put: recordingMock('cache.put', log, () => putGate.promise)
  };
  const fetcher = recordingMock('fetcher', log, () => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(operation);

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetchGate.resolve(null);
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, null]
  ]);
  assert.equal(isSettled(), false);

  putGate.resolve();
  const result = await operation;

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, null]
  ]);
});

test('fetches and stores 0 fetched value with awaited stage order', async () => {
  const key = 'key-6';
  const log = [];
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', log, () => getGate.promise),
    put: recordingMock('cache.put', log, () => putGate.promise)
  };
  const fetcher = recordingMock('fetcher', log, () => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(operation);

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetchGate.resolve(0);
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, 0]
  ]);
  assert.equal(isSettled(), false);

  putGate.resolve();
  const result = await operation;

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, 0]
  ]);
});

test('propagates cache.get rejection and does not call fetcher or cache.put', async () => {
  const key = 'key-7';
  const log = [];
  const expectedError = new Error('cache.get failed');
  const getGate = gate();

  const cache = {
    get: recordingMock('cache.get', log, () => getGate.promise),
    put: recordingMock('cache.put', log, () => Promise.resolve())
  };
  const fetcher = recordingMock('fetcher', log, () => Promise.resolve('should-not-fetch'));

  const operation = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(operation);

  await setImmediate();
  assert.deepEqual(log, [['cache.get', key]]);
  assert.equal(isSettled(), false);

  getGate.reject(expectedError);
  await assert.rejects(operation, (actual) => actual === expectedError);

  assert.deepEqual(log, [['cache.get', key]]);
});

test('propagates fetcher rejection and does not call cache.put', async () => {
  const key = 'key-8';
  const log = [];
  const expectedError = new Error('fetcher failed');
  const getGate = gate();
  const fetchGate = gate();

  const cache = {
    get: recordingMock('cache.get', log, () => getGate.promise),
    put: recordingMock('cache.put', log, () => Promise.resolve())
  };
  const fetcher = recordingMock('fetcher', log, () => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(operation);

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['cache.get', key], ['fetcher', key]]);
  assert.equal(isSettled(), false);

  fetchGate.reject(expectedError);
  await assert.rejects(operation, (actual) => actual === expectedError);

  assert.deepEqual(log, [['cache.get', key], ['fetcher', key]]);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const key = 'key-9';
  const log = [];
  const expectedError = new Error('cache.put failed');
  const getGate = gate();
  const fetchGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', log, () => getGate.promise),
    put: recordingMock('cache.put', log, () => putGate.promise)
  };
  const fetcher = recordingMock('fetcher', log, () => fetchGate.promise);

  const operation = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(operation);

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetchGate.resolve('fetched');
  await setImmediate();
  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, 'fetched']
  ]);
  assert.equal(isSettled(), false);

  putGate.reject(expectedError);
  await assert.rejects(operation, (actual) => actual === expectedError);

  assert.deepEqual(log, [
    ['cache.get', key],
    ['fetcher', key],
    ['cache.put', key, 'fetched']
  ]);
});
