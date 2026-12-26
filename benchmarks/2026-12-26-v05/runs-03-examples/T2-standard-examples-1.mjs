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

test('saveOnce saves when absent and returns true', async () => {
  const key = 'k1';
  const value = { a: 1 };
  const log = [];
  const getGate = gate();

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return getGate.promise;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      return true;
    },
  };

  const operation = saveOnce(key, value, store);
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(operation, undefined);

  getGate.resolve(undefined);
  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const key = 'k2';
  const value = { a: 2 };
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return 0;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      return true;
    },
  };

  assert.equal(await saveOnce(key, value, store), false);
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce does not save when get returns null', async () => {
  const key = 'k3';
  const value = { a: 3 };
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return null;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      return true;
    },
  };

  assert.equal(await saveOnce(key, value, store), false);
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const key = 'k4';
  const value = { a: 4 };
  const log = [];
  const expectedError = new Error('get failed');

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      throw expectedError;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      return true;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError
  );
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce propagates put rejection', async () => {
  const key = 'k5';
  const value = { a: 5 };
  const log = [];
  const expectedError = new Error('put failed');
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
  operation.then(() => {}, () => {});

  await setImmediate();
  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);

  putGate.reject(expectedError);
  await assert.rejects(
    () => operation,
    (actual) => actual === expectedError
  );
});
