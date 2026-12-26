import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce saves when the key is absent', async () => {
  const key = 'key';
  const value = 42;
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return undefined;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const key = 'key';
  const value = 42;
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return 0;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      throw new Error('put should not be called');
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce does not save when get returns null', async () => {
  const key = 'key';
  const value = 42;
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      return null;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      throw new Error('put should not be called');
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce propagates get rejection and never calls put', async () => {
  const key = 'key';
  const value = 42;
  const expectedError = new Error('get failed');
  const log = [];

  const store = {
    get: async (k) => {
      log.push(['get', k]);
      throw expectedError;
    },
    put: async (k, v) => {
      log.push(['put', k, v]);
      throw new Error('put should not be called');
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [['get', key]]);
});

test('saveOnce propagates put rejection', async () => {
  const key = 'key';
  const value = 42;
  const expectedError = new Error('put failed');
  const log = [];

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
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);
});
