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

function recordingFetchOne(log, values) {
  return async (id) => {
    log.push([id]);
    return values[log.length - 1];
  };
}

test('returns [] and makes no calls for empty input', async () => {
  const log = [];
  const fetchOne = recordingFetchOne(log, []);

  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('preserves order, id types, values, and object identity', async () => {
  const objectValue = { marker: 'same' };
  const log = [];
  const fetchOne = async (id) => {
    log.push([id]);
    if (id === 'a') return null;
    if (id === 1) return 0;
    if (id === 'b') return objectValue;
    if (id === 2) return 'two';
    throw new Error('unexpected id');
  };

  const ids = ['a', 1, 'b', 2, 'a'];
  const snapshot = [...ids];

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(ids, snapshot);
  assert.notEqual(result, ids);
  assert.equal(result.length, 5);

  assert.deepEqual(result[0], { id: 'a', value: null });
  assert.equal(result[0].id, 'a');
  assert.equal(result[0].value, null);

  assert.deepEqual(result[1], { id: 1, value: 0 });
  assert.equal(result[1].id, 1);
  assert.equal(result[1].value, 0);

  assert.deepEqual(result[2], { id: 'b', value: objectValue });
  assert.equal(result[2].id, 'b');
  assert.equal(result[2].value, objectValue);

  assert.deepEqual(result[3], { id: 2, value: 'two' });
  assert.equal(result[3].id, 2);
  assert.equal(result[3].value, 'two');

  assert.deepEqual(result[4], { id: 'a', value: null });
  assert.equal(result[4].id, 'a');
  assert.equal(result[4].value, null);

  assert.deepEqual(log, [
    ['a'],
    [1],
    ['b'],
    [2],
    ['a'],
  ]);
});

test('calls each id exactly once in original order and awaits each fetch before starting the next', async () => {
  const log = [];
  const first = gate();
  const second = gate();
  const third = gate();

  const fetchOne = async (id) => {
    log.push([id]);
    if (id === 'a') return first.promise;
    if (id === 'b') return second.promise;
    if (id === 'c') return third.promise;
    throw new Error('unexpected id');
  };

  const operation = collectResults(['a', 'b', 'c'], fetchOne);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['a']]);
  assert.equal(settled, false);

  first.resolve('a-value');
  await setImmediate();
  assert.deepEqual(log, [['a'], ['b']]);
  assert.equal(settled, false);

  second.resolve('b-value');
  await setImmediate();
  assert.deepEqual(log, [['a'], ['b'], ['c']]);
  assert.equal(settled, false);

  third.resolve('c-value');
  const result = await operation;

  assert.deepEqual(result, [
    { id: 'a', value: 'a-value' },
    { id: 'b', value: 'b-value' },
    { id: 'c', value: 'c-value' },
  ]);
  assert.equal(settled, true);
});

test('propagates the same Error instance and does not call later ids', async () => {
  const expectedError = new Error('failure');
  const log = [];
  const first = gate();
  const second = gate();

  const fetchOne = async (id) => {
    log.push([id]);
    if (id === 'a') return first.promise;
    if (id === 'b') return second.promise;
    throw new Error('unexpected id');
  };

  const operation = collectResults(['a', 'b', 'c'], fetchOne);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError,
  );
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['a']]);

  first.reject(expectedError);
  await check;

  assert.deepEqual(log, [['a']]);
});

test('propagates the same Error instance from a later fetch and does not call remaining ids', async () => {
  const expectedError = new Error('later failure');
  const log = [];
  const first = gate();
  const second = gate();
  const third = gate();

  const fetchOne = async (id) => {
    log.push([id]);
    if (id === 'a') return first.promise;
    if (id === 'b') return second.promise;
    if (id === 'c') return third.promise;
    throw new Error('unexpected id');
  };

  const operation = collectResults(['a', 'b', 'c'], fetchOne);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError,
  );
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['a']]);

  first.resolve('a-value');
  await setImmediate();
  assert.deepEqual(log, [['a'], ['b']]);

  second.reject(expectedError);
  await check;

  assert.deepEqual(log, [['a'], ['b']]);
});
