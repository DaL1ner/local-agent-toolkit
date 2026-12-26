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

function recordingFetchOne(log, gates) {
  return async (...args) => {
    log.push(args);
    return gates[args[0]].promise;
  };
}

test('returns [] for empty input and makes no fetch calls', async () => {
  const log = [];
  const fetchOne = recordingFetchOne(log, {});
  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('preserves order, id type, and fetched values for multiple ids', async () => {
  const ids = ['a', 1, 'b', 2, 'a'];
  const originalIds = [...ids];
  const objectValue = { marker: 'object' };
  const values = {
    a: null,
    1: 0,
    b: objectValue,
    2: 'two',
  };

  const log = [];
  const fetchOne = async (...args) => {
    log.push(args);
    return values[args[0]];
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [
    ['a'],
    [1],
    ['b'],
    [2],
    ['a'],
  ]);
  assert.deepEqual(result, [
    { id: 'a', value: null },
    { id: 1, value: 0 },
    { id: 'b', value: objectValue },
    { id: 2, value: 'two' },
    { id: 'a', value: null },
  ]);
  assert.equal(result[2].value, objectValue);
  assert.deepEqual(ids, originalIds);
  assert.notEqual(result, ids);
});

test('calls fetchOne exactly once per id in original order and awaits each completion', async () => {
  const ids = ['first', 'second', 'third'];
  const gates = {
    first: gate(),
    second: gate(),
    third: gate(),
  };
  const log = [];
  const fetchOne = recordingFetchOne(log, gates);

  const operation = collectResults(ids, fetchOne);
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
  assert.deepEqual(log, [['first']]);
  assert.equal(settled, false);

  gates.first.resolve('first-value');
  await setImmediate();
  assert.deepEqual(log, [['first'], ['second']]);
  assert.equal(settled, false);

  gates.second.resolve('second-value');
  await setImmediate();
  assert.deepEqual(log, [['first'], ['second'], ['third']]);
  assert.equal(settled, false);

  gates.third.resolve('third-value');
  const result = await operation;

  assert.deepEqual(result, [
    { id: 'first', value: 'first-value' },
    { id: 'second', value: 'second-value' },
    { id: 'third', value: 'third-value' },
  ]);
  assert.equal(settled, true);
});

test('calls fetchOne with exactly one argument for each id', async () => {
  const ids = ['a', 1, 'b'];
  const log = [];
  const fetchOne = async (...args) => {
    log.push(args);
    return args[0];
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [
    ['a'],
    [1],
    ['b'],
  ]);
  assert.deepEqual(result, [
    { id: 'a', value: 'a' },
    { id: 1, value: 1 },
    { id: 'b', value: 'b' },
  ]);
});

test('preserves duplicate ids and calls fetchOne for each occurrence', async () => {
  const ids = ['x', 'x', 'x'];
  const log = [];
  const fetchOne = async (...args) => {
    log.push(args);
    return args[0];
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(result, [
    { id: 'x', value: 'x' },
    { id: 'x', value: 'x' },
    { id: 'x', value: 'x' },
  ]);
  assert.deepEqual(log, [
    ['x'],
    ['x'],
    ['x'],
  ]);
});

test('propagates the same Error instance and does not call later ids', async () => {
  const ids = ['first', 'second', 'third'];
  const gates = {
    first: gate(),
    second: gate(),
    third: gate(),
  };
  const log = [];
  const fetchOne = recordingFetchOne(log, gates);

  const expectedError = new Error('fetch failed');
  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['first']]);

  gates.first.reject(expectedError);
  await check;

  assert.deepEqual(log, [['first']]);
});

test('does not mutate the input ids array', async () => {
  const ids = ['a', 1, 'b'];
  const original = [...ids];
  const fetchOne = async (...args) => args[0];

  await collectResults(ids, fetchOne);

  assert.deepEqual(ids, original);
  assert.equal(ids.length, 3);
  assert.equal(ids[0], 'a');
  assert.equal(ids[1], 1);
  assert.equal(ids[2], 'b');
});
