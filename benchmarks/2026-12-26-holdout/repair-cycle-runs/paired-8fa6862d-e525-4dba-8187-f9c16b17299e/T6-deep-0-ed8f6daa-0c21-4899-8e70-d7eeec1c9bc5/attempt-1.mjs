import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { collectResults } from './subject.mjs';

function recordingMock(name, fn, log) {
  return async (...args) => {
    log.push([name, ...args]);
    return fn(...args);
  };
}

function gate() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('returns [] and makes no calls for empty input', async () => {
  const log = [];
  const fetchOne = recordingMock('fetchOne', async () => 'value', log);

  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('preserves order, id type, values, duplicates, and does not mutate input', async () => {
  const ids = [1, 'a', 1, 'b', 0];
  const original = [...ids];
  const obj = { marker: 'value' };
  const log = [];

  const fetchOne = recordingMock('fetchOne', async (id) => {
    if (id === 1) return null;
    if (id === 'a') return 0;
    if (id === 'b') return obj;
    if (id === 0) return 'zero-id';
    return undefined;
  }, log);

  const result = await collectResults(ids, fetchOne);

  assert.notEqual(result, ids);
  assert.deepEqual(log, [
    ['fetchOne', 1],
    ['fetchOne', 'a'],
    ['fetchOne', 1],
    ['fetchOne', 'b'],
    ['fetchOne', 0],
  ]);
  assert.deepEqual(result, [
    { id: 1, value: null },
    { id: 'a', value: 0 },
    { id: 1, value: null },
    { id: 'b', value: obj },
    { id: 0, value: 'zero-id' },
  ]);
  assert.equal(result[0].value, null);
  assert.equal(result[1].value, 0);
  assert.equal(result[3].value, obj);
  assert.equal(result[0].id, 1);
  assert.equal(typeof result[0].id, 'number');
  assert.equal(result[1].id, 'a');
  assert.equal(typeof result[1].id, 'string');
  assert.equal(result[4].id, 0);
  assert.equal(typeof result[4].id, 'number');
  assert.deepEqual(ids, original);
});

test('awaits each fetch before starting the next and remains pending until last resolves', async () => {
  const ids = [1, 2, 3];
  const log = [];
  const gates = [gate(), gate(), gate()];

  const fetchOne = async (id) => {
    log.push(['fetchOne', id]);
    return gates[id - 1].promise;
  };

  const operation = collectResults(ids, fetchOne);
  let settled = false;
  operation.then(() => {
    settled = true;
  }, () => {
    settled = true;
  });

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['fetchOne', 1]]);

  gates[0].resolve('value-1');
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['fetchOne', 1],
    ['fetchOne', 2],
  ]);

  gates[1].resolve('value-2');
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['fetchOne', 1],
    ['fetchOne', 2],
    ['fetchOne', 3],
  ]);

  gates[2].resolve('value-3');
  const result = await operation;

  assert.equal(settled, true);
  assert.deepEqual(result, [
    { id: 1, value: 'value-1' },
    { id: 2, value: 'value-2' },
    { id: 3, value: 'value-3' },
  ]);
});

test('propagates the same Error instance and never calls later ids', async () => {
  const ids = [1, 2, 3];
  const log = [];
  const expectedError = new Error('failure');
  const pending = gate();

  const fetchOne = async (id) => {
    log.push(['fetchOne', id]);
    if (id === 1) return pending.promise;
    return 'value';
  };

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['fetchOne', 1]]);

  pending.reject(expectedError);
  await check;

  assert.deepEqual(log, [['fetchOne', 1]]);
});
