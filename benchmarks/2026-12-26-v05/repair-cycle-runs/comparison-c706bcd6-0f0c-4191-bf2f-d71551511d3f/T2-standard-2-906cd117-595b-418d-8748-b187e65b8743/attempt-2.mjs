import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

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

test('saveOnce saves when key is absent', async () => {
  const log = [];

  const store = {
    get: recordingMock('get', async () => undefined, log),
    put: recordingMock('put', async () => undefined, log),
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce awaits put before returning true', async () => {
  const log = [];
  const pending = gate();

  const store = {
    get: recordingMock('get', async () => undefined, log),
    put: recordingMock('put', async () => pending.promise, log),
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

  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    assert.deepEqual(log, [
      ['get', 'key'],
      ['put', 'key', 'value'],
    ]);
  } finally {
    pending.resolve(undefined);
  }

  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const log = [];

  const store = {
    get: recordingMock('get', async () => 0, log),
    put: recordingMock('put', async () => undefined, log),
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('saveOnce does not save when get returns null', async () => {
  const log = [];

  const store = {
    get: recordingMock('get', async () => null, log),
    put: recordingMock('put', async () => undefined, log),
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('saveOnce propagates get rejection and never calls put', async () => {
  const log = [];
  const expectedError = new Error('get failed');

  const store = {
    get: recordingMock('get', async () => {
      throw expectedError;
    }, log),
    put: recordingMock('put', async () => undefined, log),
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const log = [];
  const expectedError = new Error('put failed');

  const store = {
    get: recordingMock('get', async () => undefined, log),
    put: recordingMock('put', async () => {
      throw expectedError;
    }, log),
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
