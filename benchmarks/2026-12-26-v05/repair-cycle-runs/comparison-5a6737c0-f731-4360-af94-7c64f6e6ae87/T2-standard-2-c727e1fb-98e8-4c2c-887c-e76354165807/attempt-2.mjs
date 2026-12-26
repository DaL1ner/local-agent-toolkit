import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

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

test('saveOnce saves when get returns undefined', async () => {
  const log = [];
  const getGate = gate();
  const putGate = gate();

  const store = {
    get: recordingMock('get', async () => getGate.promise, log),
    put: recordingMock('put', async () => putGate.promise, log),
  };

  const operation = saveOnce('key', 'value', store);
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

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  getGate.resolve(undefined);

  await setImmediate();

  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
  assert.equal(settled, false);

  putGate.resolve(undefined);

  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const log = [];
  const getGate = gate();

  const store = {
    get: recordingMock('get', async () => getGate.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };

  const operation = saveOnce('key', 'value', store);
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

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  getGate.resolve(0);

  assert.equal(await operation, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce does not save when get returns null', async () => {
  const log = [];
  const getGate = gate();

  const store = {
    get: recordingMock('get', async () => getGate.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };

  const operation = saveOnce('key', 'value', store);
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

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  getGate.resolve(null);

  assert.equal(await operation, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const log = [];
  const getGate = gate();
  const expectedError = new Error('get failed');

  const store = {
    get: recordingMock('get', async () => getGate.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };

  const operation = saveOnce('key', 'value', store);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();

  assert.deepEqual(log, [['get', 'key']]);

  getGate.reject(expectedError);

  await check;
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce propagates put rejection', async () => {
  const log = [];
  const getGate = gate();
  const putGate = gate();
  const expectedError = new Error('put failed');

  const store = {
    get: recordingMock('get', async () => getGate.promise, log),
    put: recordingMock('put', async () => {
      await putGate.promise;
      throw expectedError;
    }, log),
  };

  const operation = saveOnce('key', 'value', store);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();

  assert.deepEqual(log, [['get', 'key']]);

  getGate.resolve(undefined);

  await setImmediate();

  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);

  putGate.reject(expectedError);

  await check;
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
