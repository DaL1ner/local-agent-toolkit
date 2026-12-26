import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

function createMocks(key) {
  const getArgs = [];
  const fetchArgs = [];
  const putArgs = [];

  const getPromise = new Promise((resolve, reject) => {
    getResolve = resolve;
    getReject = reject;
  });

  const fetchPromise = new Promise((resolve, reject) => {
    fetchResolve = resolve;
    fetchReject = reject;
  });

  const putPromise = new Promise((resolve, reject) => {
    putResolve = resolve;
    putReject = reject;
  });

  let getResolve;
  let getReject;
  let fetchResolve;
  let fetchReject;
  let putResolve;
  let putReject;

  const cache = {
    get: (k, ...extra) => {
      getArgs.push([k, ...extra]);
      return getPromise;
    },
    put: (k, v, ...extra) => {
      putArgs.push([k, v, ...extra]);
      return putPromise;
    },
  };

  const fetcher = (k, ...extra) => {
    fetchArgs.push([k, ...extra]);
    return fetchPromise;
  };

  return {
    key,
    getArgs,
    fetchArgs,
    putArgs,
    getResolve,
    getReject,
    fetchResolve,
    fetchReject,
    putResolve,
    putReject,
    cache,
    fetcher,
  };
}

function trackSettlement(promise) {
  let settled = false;
  promise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );
  return () => settled;
}

test('cache hit with null returns null and does not call fetcher or put', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, cache, fetcher } = createMocks('k');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(null);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), true);
  assert.equal(await promise, null);
});

test('cache hit with 0 returns 0 and does not call fetcher or put', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, cache, fetcher } = createMocks('k');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(0);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), true);
  assert.equal(await promise, 0);
});

test('cache hit with false returns false and does not call fetcher or put', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, cache, fetcher } = createMocks('k');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(false);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), true);
  assert.equal(await promise, false);
});

test('cache miss with fetched null calls fetcher and put once, then returns null', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, fetchResolve, putResolve, cache, fetcher } = createMocks('k');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(undefined);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  fetchResolve(null);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', null]]);
  assert.equal(isSettled(), false);

  putResolve();
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', null]]);
  assert.equal(isSettled(), true);
  assert.equal(await promise, null);
});

test('cache miss with fetched 0 calls fetcher and put once, then returns 0', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, fetchResolve, putResolve, cache, fetcher } = createMocks('k');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(undefined);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  fetchResolve(0);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', 0]]);
  assert.equal(isSettled(), false);

  putResolve();
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', 0]]);
  assert.equal(isSettled(), true);
  assert.equal(await promise, 0);
});

test('cache miss with fetched object returns the same object reference', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, fetchResolve, putResolve, cache, fetcher } = createMocks('k');
  const fetchedValue = { value: 1 };
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(undefined);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  fetchResolve(fetchedValue);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', fetchedValue]]);
  assert.equal(isSettled(), false);

  putResolve();
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', fetchedValue]]);
  assert.equal(isSettled(), true);
  assert.equal(await promise, fetchedValue);
});

test('get rejection propagates the same error instance and stops before fetcher and put', async () => {
  const { key, getArgs, fetchArgs, putArgs, getReject, cache, fetcher } = createMocks('k');
  const error = new Error('get failed');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getReject(error);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), true);

  await assert.rejects(async () => promise, (actual) => actual === error);
});

test('fetcher rejection propagates the same error instance and stops before put', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, fetchReject, cache, fetcher } = createMocks('k');
  const error = new Error('fetcher failed');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(undefined);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  fetchReject(error);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), true);

  await assert.rejects(async () => promise, (actual) => actual === error);
});

test('put rejection propagates the same error instance after fetcher succeeds', async () => {
  const { key, getArgs, fetchArgs, putArgs, getResolve, fetchResolve, putReject, cache, fetcher } = createMocks('k');
  const error = new Error('put failed');
  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  await setImmediate();
  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, []);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  getResolve(undefined);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, []);
  assert.equal(isSettled(), false);

  fetchResolve('fetched');
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', 'fetched']]);
  assert.equal(isSettled(), false);

  putReject(error);
  await setImmediate();

  assert.deepEqual(getArgs, [['k']]);
  assert.deepEqual(fetchArgs, [['k']]);
  assert.deepEqual(putArgs, [['k', 'fetched']]);
  assert.equal(isSettled(), true);

  await assert.rejects(async () => promise, (actual) => actual === error);
});
