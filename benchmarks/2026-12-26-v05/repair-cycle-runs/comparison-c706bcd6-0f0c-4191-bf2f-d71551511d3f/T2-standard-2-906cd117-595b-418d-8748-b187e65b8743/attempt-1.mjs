import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce saves when key is absent', async () => {
  const log = [];

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      return undefined;
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const log = [];

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return 0;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      return undefined;
    },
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
    get: async (key) => {
      log.push(['get', key]);
      return null;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      return undefined;
    },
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
    get: async (key) => {
      log.push(['get', key]);
      throw expectedError;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      return undefined;
    },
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
    get: async (key) => {
      log.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      throw expectedError;
    },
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
