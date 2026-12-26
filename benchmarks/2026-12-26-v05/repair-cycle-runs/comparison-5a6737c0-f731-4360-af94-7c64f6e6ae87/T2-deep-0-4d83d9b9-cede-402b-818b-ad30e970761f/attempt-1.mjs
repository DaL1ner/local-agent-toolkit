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

test('absent: awaits put exactly once and returns true', async () => {
  const key = 'key';
  const value = 'value';
  const log = [];
  const pending = gate();

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return undefined;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      return pending.promise;
    },
  };

  const operation = saveOnce(key, value, store);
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

  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pending.resolve(undefined);

  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);
});

test('zero: returns false without put', async () => {
  const key = 'key';
  const value = 'value';
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return 0;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
    },
  };

  assert.equal(await saveOnce(key, value, store), false);
  assert.deepEqual(log, [['get', key]]);
});

test('null: returns false without put', async () => {
  const key = 'key';
  const value = 'value';
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return null;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
    },
  };

  assert.equal(await saveOnce(key, value, store), false);
  assert.deepEqual(log, [['get', key]]);
});

test('get rejection: propagates error and never puts', async () => {
  const key = 'key';
  const value = 'value';
  const log = [];
  const expectedError = new Error('get failed');

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      throw expectedError;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [['get', key]]);
});

test('put rejection: propagates error', async () => {
  const key = 'key';
  const value = 'value';
  const log = [];
  const expectedError = new Error('put failed');

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return undefined;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      throw expectedError;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);
});
