import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { collectResults } from './subject.mjs';

function gate() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('returns an empty array and makes no fetch calls for empty input', async () => {
  const ids = [];
  const log = [];
  const fetchOne = (...args) => {
    log.push(args);
    return 'should-not-be-called';
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
  assert.deepEqual(ids, []);
});

test('calls fetchOne once per id in original order with exactly one argument', async () => {
  const ids = ['a', 'b', 'c'];
  const log = [];
  const fetchOne = (...args) => {
    log.push(args);
    return args[0];
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [['a'], ['b'], ['c']]);
  assert.deepEqual(result, [
    { id: 'a', value: 'a' },
    { id: 'b', value: 'b' },
    { id: 'c', value: 'c' },
  ]);
  assert.deepEqual(ids, ['a', 'b', 'c']);
});

test('awaits each fetch before starting the next and stays pending until the last fetch resolves', async () => {
  const ids = ['a', 'b', 'c'];
  const log = [];
  const gates = {
    a: gate(),
    b: gate(),
    c: gate(),
  };

  const fetchOne = (id) => {
    log.push(id);
    return gates[id].promise;
  };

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
  assert.equal(settled, false);
  assert.deepEqual(log, ['a']);

  gates.a.resolve('value-a');
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, ['a', 'b']);

  gates.b.resolve('value-b');
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, ['a', 'b', 'c']);

  gates.c.resolve('value-c');
  assert.deepEqual(await operation, [
    { id: 'a', value: 'value-a' },
    { id: 'b', value: 'value-b' },
    { id: 'c', value: 'value-c' },
  ]);
});

test('preserves original id types and fetched values, including null, 0, and object identity', async () => {
  const ids = [1, '1', 2];
  const objectValue = { marker: 'keep' };
  const log = [];
  const fetchOne = (...args) => {
    log.push(args);
    if (args[0] === 1) return null;
    if (args[0] === '1') return 0;
    return objectValue;
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [[1], ['1'], [2]]);
  assert.equal(result.length, 3);

  assert.equal(result[0].id, 1);
  assert.equal(result[0].value, null);

  assert.equal(result[1].id, '1');
  assert.equal(result[1].value, 0);

  assert.equal(result[2].id, 2);
  assert.equal(result[2].value, objectValue);

  assert.deepEqual(ids, [1, '1', 2]);
});

test('supports duplicate ids and calls fetchOne once for each occurrence', async () => {
  const ids = ['a', 'a', 1, 1];
  const log = [];
  const fetchOne = (...args) => {
    log.push(args);
    return args[0];
  };

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(log, [['a'], ['a'], [1], [1]]);
  assert.deepEqual(result, [
    { id: 'a', value: 'a' },
    { id: 'a', value: 'a' },
    { id: 1, value: 1 },
    { id: 1, value: 1 },
  ]);
  assert.deepEqual(ids, ['a', 'a', 1, 1]);
});

test('does not mutate the input array', async () => {
  const ids = ['a', 'b', 'c'];
  const originalIds = [...ids];
  const fetchOne = (id) => id;

  await collectResults(ids, fetchOne);

  assert.deepEqual(ids, originalIds);
  assert.equal(ids.length, 3);
  assert.equal(ids[0], 'a');
  assert.equal(ids[1], 'b');
  assert.equal(ids[2], 'c');
});

test('propagates the same Error instance when the first fetch rejects and never calls later ids', async () => {
  const ids = ['a', 'b', 'c'];
  const log = [];
  const gates = {
    a: gate(),
    b: gate(),
    c: gate(),
  };
  const expectedError = new Error('first fetch failed');

  const fetchOne = (id) => {
    log.push(id);
    return gates[id].promise;
  };

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, ['a']);

  gates.a.reject(expectedError);
  await setImmediate();
  assert.deepEqual(log, ['a']);

  await check;
});

test('propagates the same Error instance when a later fetch rejects and never calls subsequent ids', async () => {
  const ids = ['a', 'b', 'c'];
  const log = [];
  const gates = {
    a: gate(),
    b: gate(),
    c: gate(),
  };
  const expectedError = new Error('second fetch failed');

  const fetchOne = (id) => {
    log.push(id);
    return gates[id].promise;
  };

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, ['a']);

  gates.a.resolve('value-a');
  await setImmediate();
  assert.deepEqual(log, ['a', 'b']);

  gates.b.reject(expectedError);
  await setImmediate();
  assert.deepEqual(log, ['a', 'b']);

  await check;
});
