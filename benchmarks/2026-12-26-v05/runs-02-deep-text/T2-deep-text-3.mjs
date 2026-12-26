import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';
import { setImmediate } from 'node:timers/promises';

test('saveOnce returns true and calls put once when get returns undefined', async () => {
  const calls = [];
  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      return getPromise;
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
    },
  };

  const resultPromise = saveOnce('key', 'value', store);
  let settled = false;
  resultPromise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();

  assert.equal(settled, false);
  assert.deepEqual(calls, [['get', 'key']]);

  resolveGet(undefined);

  const result = await resultPromise;
  assert.equal(result, true);
  assert.deepEqual(calls, [['get', 'key'], ['put', 'key', 'value']]);
});

test('saveOnce returns false and does not call put when get returns 0', async () => {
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

test('saveOnce returns false and does not call put when get returns null', async () => {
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

test('saveOnce propagates get rejection and never calls put', async () => {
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
    (actual) => actual === expectedError,
  );

  assert.deepEqual(calls, [['get', 'key']]);
});

test('saveOnce propagates put rejection after get returns undefined', async () => {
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
    (actual) => actual === expectedError,
  );

  assert.deepEqual(calls, [['get', 'key'], ['put', 'key', 'value']]);
});
