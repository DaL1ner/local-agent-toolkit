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

function recordingFetchOne(log, fetchImpl) {
  return async (...args) => {
    log.push(args);
    return fetchImpl(...args);
  };
}

test('empty input returns [] and makes no calls', async () => {
  const log = [];
  const fetchOne = recordingFetchOne(log, async (id) => id);

  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('calls fetchOne once per id in original order with exactly one argument', async () => {
  const log = [];
  const fetchOne = recordingFetchOne(log, async (id) => id);

  const ids = ['a', 1, 'a', 2, 'b'];
  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [
    ['a'],
    [1],
    ['a'],
    [2],
    ['b'],
  ]);
  assert.deepEqual(result, [
    { id: 'a', value: 'a' },
    { id: 1, value: 1 },
    { id: 'a', value: 'a' },
    { id: 2, value: 2 },
    { id: 'b', value: 'b' },
  ]);
  assert.notEqual(result, ids);
});

test('preserves original id type and fetched values, including null, 0, and object identity', async () => {
  const objectValue = { marker: 'object' };
  const log = [];
  const fetchOne = recordingFetchOne(log, async (id) => {
    if (id === 'null') return null;
    if (id === 'zero') return 0;
    if (id === 'object') return objectValue;
    return id;
  });

  const ids = ['null', 'zero', 'object', 0, 'string'];
  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [
    ['null'],
    ['zero'],
    ['object'],
    [0],
    ['string'],
  ]);
  assert.equal(result.length, 5);
  assert.equal(result[0].id, 'null');
  assert.equal(result[0].value, null);
  assert.equal(result[1].id, 'zero');
  assert.equal(result[1].value, 0);
  assert.equal(result[2].id, 'object');
  assert.equal(result[2].value, objectValue);
  assert.equal(result[3].id, 0);
  assert.equal(result[3].value, 0);
  assert.equal(result[4].id, 'string');
  assert.equal(result[4].value, 'string');
});

test('does not mutate the input array', async () => {
  const ids = ['a', 1, 'b'];
  const original = [...ids];
  const log = [];
  const fetchOne = recordingFetchOne(log, async (id) => id);

  await collectResults(ids, fetchOne);

  assert.deepEqual(ids, original);
  assert.deepEqual(log, [
    ['a'],
    [1],
    ['b'],
  ]);
});

test('final promise remains pending until the last fetch resolves', async () => {
  const gates = [gate(), gate(), gate()];
  const log = [];
  const fetchOne = recordingFetchOne(log, async (id) => {
    return gates[log.length - 1].promise;
  });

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

  gates[0].resolve('a');

  await setImmediate();

  assert.deepEqual(log, [['a'], ['b']]);
  assert.equal(settled, false);

  gates[1].resolve('b');

  await setImmediate();

  assert.deepEqual(log, [['a'], ['b'], ['c']]);
  assert.equal(settled, false);

  gates[2].resolve('c');

  const result = await operation;

  assert.deepEqual(result, [
    { id: 'a', value: 'a' },
    { id: 'b', value: 'b' },
    { id: 'c', value: 'c' },
  ]);
});

test('propagates the exact same Error instance and never calls later ids', async () => {
  const expectedError = new Error('fetch failed');
  const gates = [gate(), gate()];
  const log = [];
  const fetchOne = recordingFetchOne(log, async (id) => {
    return gates[log.length - 1].promise;
  });

  const operation = collectResults(['a', 'b'], fetchOne);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError,
  );
  check.catch(() => {});

  await setImmediate();

  assert.deepEqual(log, [['a']]);

  gates[0].reject(expectedError);

  await check;

  assert.deepEqual(log, [['a']]);
});
