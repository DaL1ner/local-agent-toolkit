import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { collectResults } from './subject.mjs';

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

test('empty input returns [] and makes no calls', async () => {
  const log = [];
  const fetchOne = recordingMock('fetchOne', async () => 'value', log);

  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('preserves order, original id type, and fetched values including null, 0, and object identity', async () => {
  const ids = ['a', 1, 'a'];
  const before = [...ids];
  const log = [];
  const obj = { marker: 'object' };
  const values = [null, 0, obj];
  let index = 0;

  const fetchOne = recordingMock('fetchOne', async () => values[index++], log);

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(ids, before);
  assert.deepEqual(log, [
    ['fetchOne', 'a'],
    ['fetchOne', 1],
    ['fetchOne', 'a'],
  ]);
  assert.notEqual(result, ids);
  assert.equal(result.length, 3);

  assert.equal(result[0].id, 'a');
  assert.equal(result[1].id, 1);
  assert.equal(result[2].id, 'a');

  assert.equal(result[0].value, null);
  assert.equal(result[1].value, 0);
  assert.equal(result[2].value, obj);
});

test('calls fetchOne sequentially and keeps the final promise pending until the last fetch resolves', async () => {
  const log = [];
  const first = gate();
  const second = gate();
  const third = gate();

  const fetchOne = async (id) => {
    log.push(['fetchOne', id]);
    if (id === 'a') return first.promise;
    if (id === 'b') return second.promise;
    if (id === 'c') return third.promise;
    throw new Error('unexpected id');
  };

  const resultPromise = collectResults(['a', 'b', 'c'], fetchOne);
  let settled = false;
  resultPromise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['fetchOne', 'a']]);
  assert.equal(settled, false);

  first.resolve('a-value');
  await setImmediate();
  assert.deepEqual(log, [
    ['fetchOne', 'a'],
    ['fetchOne', 'b'],
  ]);
  assert.equal(settled, false);

  second.resolve('b-value');
  await setImmediate();
  assert.deepEqual(log, [
    ['fetchOne', 'a'],
    ['fetchOne', 'b'],
    ['fetchOne', 'c'],
  ]);
  assert.equal(settled, false);

  third.resolve('c-value');
  const result = await resultPromise;

  assert.deepEqual(result, [
    { id: 'a', value: 'a-value' },
    { id: 'b', value: 'b-value' },
    { id: 'c', value: 'c-value' },
  ]);
  assert.deepEqual(log, [
    ['fetchOne', 'a'],
    ['fetchOne', 'b'],
    ['fetchOne', 'c'],
  ]);
});

test('propagates the same Error instance and never calls later ids', async () => {
  const log = [];
  const expectedError = new Error('failure');
  const first = gate();
  const second = gate();

  const fetchOne = async (id) => {
    log.push(['fetchOne', id]);
    if (id === 'a') return first.promise;
    if (id === 'b') return second.promise;
    return 'c-value';
  };

  const resultPromise = collectResults(['a', 'b', 'c'], fetchOne);
  const check = assert.rejects(resultPromise, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['fetchOne', 'a']]);

  first.resolve('a-value');
  await setImmediate();
  assert.deepEqual(log, [
    ['fetchOne', 'a'],
    ['fetchOne', 'b'],
  ]);

  second.reject(expectedError);
  await check;

  assert.deepEqual(log, [
    ['fetchOne', 'a'],
    ['fetchOne', 'b'],
  ]);
});
