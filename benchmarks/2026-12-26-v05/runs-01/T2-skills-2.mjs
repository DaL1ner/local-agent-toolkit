import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce saves when key is absent', async () => {
  const calls = [];
  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, true);
  assert.deepEqual(calls, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const calls = [];
  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      return 0;
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(calls, [['get', 'key']]);
});

test('saveOnce does not save when get returns null', async () => {
  const calls = [];
  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      return null;
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(calls, [['get', 'key']]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const calls = [];
  const expectedError = new Error('get failed');
  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      throw expectedError;
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
    },
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError
  );

  assert.deepEqual(calls, [['get', 'key']]);
});

test('saveOnce propagates put rejection', async () => {
  const calls = [];
  const expectedError = new Error('put failed');
  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
      throw expectedError;
    },
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError
  );

  assert.deepEqual(calls, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
