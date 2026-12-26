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

function recordingFetchOne(values, log) {
  let callIndex = 0;
  return async (id) => {
    log.push([id]);
    return values[callIndex++];
  };
}

test('returns [] for empty input and makes no fetch calls', async () => {
  const log = [];
  const fetchOne = recordingFetchOne([], log);
  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('preserves order, id type, and values for mixed ids and values', async () => {
  const ids = ['a', 1, 'b', 2, 'a'];
  const valueB = { name: 'x' };
  const values = [null, 0, valueB, 'done', 42];
  const log = [];
  const fetchOne = recordingFetchOne(values, log);

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [['a'], [1], ['b'], [2], ['a']]);
  assert.notEqual(result, ids);
  assert.equal(result.length, 5);
  assert.equal(result[0].id, 'a');
  assert.equal(result[0].value, null);
  assert.equal(result[1].id, 1);
  assert.equal(result[1].value, 0);
  assert.equal(result[2].id, 'b');
  assert.equal(result[2].value, valueB);
  assert.equal(result[3].id, 2);
  assert.equal(result[3].value, 'done');
  assert.equal(result[4].id, 'a');
  assert.equal(result[4].value, 42);
});

test('preserves object identity for fetched values', async () => {
  const ids = ['a', 'b'];
  const valueA = { a: 1 };
  const valueB = { b: 2 };
  const fetchOne = async (id) => (id === 'a' ? valueA : valueB);

  const result = await collectResults(ids, fetchOne);

  assert.equal(result[0].value, valueA);
  assert.equal(result[1].value, valueB);
});

test('does not mutate the input array', async () => {
  const ids = ['a', 1, 'b'];
  const original = [...ids];
  const fetchOne = async () => null;

  await collectResults(ids, fetchOne);

  assert.deepEqual(ids, original);
  assert.equal(ids.length, 3);
});

test('calls fetchOne exactly once per id in original order and awaits each completion', async () => {
  const ids = ['a', 'b', 'c'];
  const gates = [gate(), gate(), gate()];
  const log = [];
  let callIndex = 0;

  const fetchOne = async (id) => {
    log.push(id);
    return gates[callIndex++].promise;
  };

  const operation = collectResults(ids, fetchOne);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, ['a']);
  assert.equal(settled, false);

  gates[0].resolve('value-a');
  await setImmediate();
  assert.deepEqual(log, ['a', 'b']);
  assert.equal(settled, false);

  gates[1].resolve('value-b');
  await setImmediate();
  assert.deepEqual(log, ['a', 'b', 'c']);
  assert.equal(settled, false);

  gates[2].resolve('value-c');
  const result = await operation;

  assert.deepEqual(result, [
    { id: 'a', value: 'value-a' },
    { id: 'b', value: 'value-b' },
    { id: 'c', value: 'value-c' },
  ]);
});

test('final promise remains pending until the last fetch resolves', async () => {
  const ids = ['a', 'b'];
  const firstGate = gate();
  const lastGate = gate();
  const log = [];
  let callIndex = 0;

  const fetchOne = async (id) => {
    log.push(id);
    return callIndex++ === 0 ? firstGate.promise : lastGate.promise;
  };

  const operation = collectResults(ids, fetchOne);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, ['a']);
  assert.equal(settled, false);

  firstGate.resolve('first');
  await setImmediate();
  assert.deepEqual(log, ['a', 'b']);
  assert.equal(settled, false);

  lastGate.resolve('last');
  const result = await operation;

  assert.deepEqual(result, [
    { id: 'a', value: 'first' },
    { id: 'b', value: 'last' },
  ]);
});

test('propagates the exact same Error instance and does not call later ids', async () => {
  const ids = ['a', 'b', 'c'];
  const expectedError = new Error('fetch failed');
  const log = [];

  const fetchOne = async (id) => {
    log.push(id);
    if (id === 'b') {
      throw expectedError;
    }
    return null;
  };

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, ['a', 'b']);

  await check;
  assert.deepEqual(log, ['a', 'b']);
});

test('does not call later ids after an earlier rejection', async () => {
  const ids = [1, 2, 3];
  const expectedError = new Error('stop');
  const log = [];

  const fetchOne = async (id) => {
    log.push(id);
    if (id === 2) {
      throw expectedError;
    }
    return id;
  };

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [1, 2]);

  await check;
  assert.deepEqual(log, [1, 2]);
});

test('passes exactly one argument to fetchOne', async () => {
  const ids = ['a', 1];
  const calls = [];

  const fetchOne = async (...args) => {
    calls.push(args);
    return null;
  };

  await collectResults(ids, fetchOne);

  assert.deepEqual(calls, [['a'], [1]]);
});
