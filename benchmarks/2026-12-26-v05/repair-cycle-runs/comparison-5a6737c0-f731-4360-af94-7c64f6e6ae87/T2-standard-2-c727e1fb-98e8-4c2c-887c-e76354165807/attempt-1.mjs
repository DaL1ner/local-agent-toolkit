import { test } from 'node:test';
import assert from 'node:assert/strict';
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

test('saveOnce saves when get returns undefined', async () => {
  const log = [];
  const pending = gate();

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return pending.promise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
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

  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  pending.resolve(undefined);

  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const log = [];
  const pending = gate();

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return pending.promise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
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

  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  pending.resolve(0);

  assert.equal(await operation, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce does not save when get returns null', async () => {
  const log = [];
  const pending = gate();

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return pending.promise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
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

  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  pending.resolve(null);

  assert.equal(await operation, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const log = [];
  const pending = gate();
  const expectedError = new Error('get failed');

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return pending.promise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const operation = saveOnce('key', 'value', store);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [['get', 'key']]);

  pending.reject(expectedError);

  await check;
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce propagates put rejection', async () => {
  const log = [];
  const pending = gate();
  const expectedError = new Error('put failed');

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return pending.promise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      throw expectedError;
    },
  };

  const operation = saveOnce('key', 'value', store);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [['get', 'key']]);

  pending.resolve(undefined);

  await check;
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
