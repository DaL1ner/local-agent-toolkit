import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce puts once and returns true when get returns undefined', async () => {
  const key = 'key';
  const value = 'value';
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

test('saveOnce returns false and does not put when get returns 0', async () => {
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

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(log, [
    ['get', key],
  ]);
});

test('saveOnce returns false and does not put when get returns null', async () => {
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

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(log, [
    ['get', key],
  ]);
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
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [
    ['get', key],
  ]);
});

test('saveOnce propagates put rejection after get returns undefined', async () => {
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
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [
    ['get', key],
    ['put', key, value],
  ]);
});
