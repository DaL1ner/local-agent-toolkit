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

test('saveOnce saves when the key is absent', async () => {
  const key = 'key';
  const value = 'value';
  const log = [];
  const putGate = gate();

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return undefined;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      return putGate.promise;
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

  try {
    await setImmediate();
    assert.deepEqual(log, [['get', key], ['put', key, value]]);
    assert.equal(settled, false);
  } finally {
    putGate.resolve(undefined);
  }

  const result = await operation;
  assert.equal(result, true);
  assert.deepEqual(log, [['get', key], ['put', key, value]]);
});

test('saveOnce does not put when get returns 0', async () => {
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
      return undefined;
    },
  };

  const result = await saveOnce(key, value, store);
  assert.equal(result, false);
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce does not put when get returns null', async () => {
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
      return undefined;
    },
  };

  const result = await saveOnce(key, value, store);
  assert.equal(result, false);
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce propagates get rejection and never puts', async () => {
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
      return undefined;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (err) => err === expectedError,
  );
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce propagates put rejection', async () => {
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
    (err) => err === expectedError,
  );
  assert.deepEqual(log, [['get', key], ['put', key, value]]);
});
