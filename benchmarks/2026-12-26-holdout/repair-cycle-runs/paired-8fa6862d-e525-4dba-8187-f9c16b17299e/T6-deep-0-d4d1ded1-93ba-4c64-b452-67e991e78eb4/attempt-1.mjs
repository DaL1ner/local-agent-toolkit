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

function makeControlledFetch(log) {
  const gates = [];
  const fetchOne = (...args) => {
    log.push(args);
    const currentGate = gate();
    gates.push(currentGate);
    return currentGate.promise;
  };
  return { fetchOne, gates, log };
}

test('returns [] and makes no calls for empty input', async () => {
  const ids = [];
  const log = [];
  const { fetchOne } = makeControlledFetch(log);

  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
  assert.notEqual(result, ids);
  assert.deepEqual(ids, []);
});

test('calls fetchOne once per id in original order and awaits each completion', async () => {
  const ids = ['a', 1, 'a', 2];
  const log = [];
  const { fetchOne, gates } = makeControlledFetch(log);
  const values = [null, 0, { marker: 'object' }, 'done'];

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
  assert.deepEqual(log, [['a']]);
  assert.equal(settled, false);

  gates[0].resolve(values[0]);
  await setImmediate();
  assert.deepEqual(log, [['a'], [1]]);
  assert.equal(settled, false);

  gates[1].resolve(values[1]);
  await setImmediate();
  assert.deepEqual(log, [['a'], [1], ['a']]);
  assert.equal(settled, false);

  gates[2].resolve(values[2]);
  await setImmediate();
  assert.deepEqual(log, [['a'], [1], ['a'], [2]]);
  assert.equal(settled, false);

  gates[3].resolve(values[3]);
  const result = await operation;

  assert.equal(settled, true);
  assert.equal(result.length, 4);
  assert.notEqual(result, ids);

  assert.equal(result[0].id, 'a');
  assert.equal(result[1].id, 1);
  assert.equal(typeof result[1].id, 'number');
  assert.equal(result[2].id, 'a');
  assert.equal(result[3].id, 2);
  assert.equal(typeof result[3].id, 'number');

  assert.equal(result[0].value, null);
  assert.equal(result[1].value, 0);
  assert.equal(result[2].value, values[2]);
  assert.equal(result[3].value, 'done');

  assert.deepEqual(ids, ['a', 1, 'a', 2]);
});

test('propagates the same Error instance and does not call later ids when the first fetch rejects', async () => {
  const ids = ['a', 'b', 'c'];
  const log = [];
  const { fetchOne, gates } = makeControlledFetch(log);
  const expectedError = new Error('failure');

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['a']]);

  gates[0].reject(expectedError);
  await check;

  await setImmediate();
  assert.deepEqual(log, [['a']]);
});

test('propagates the same Error instance and does not call later ids when a later fetch rejects', async () => {
  const ids = ['a', 'b', 'c'];
  const log = [];
  const { fetchOne, gates } = makeControlledFetch(log);
  const expectedError = new Error('failure');

  const operation = collectResults(ids, fetchOne);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['a']]);

  gates[0].resolve('first');
  await setImmediate();
  assert.deepEqual(log, [['a'], ['b']]);

  gates[1].reject(expectedError);
  await check;

  await setImmediate();
  assert.deepEqual(log, [['a'], ['b']]);
});
