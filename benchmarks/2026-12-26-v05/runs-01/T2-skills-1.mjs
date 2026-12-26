import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce saves when absent and returns true', async () => {
  const key = 'k1';
  const value = 'v1';
  const calls = [];

  const store = {
    async get(k) {
      calls.push(['get', k]);
      return undefined;
    },
    async put(k, v) {
      calls.push(['put', k, v]);
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(calls, [
    ['get', key],
    ['put', key, value],
  ]);
});

test('saveOnce does not save when existing value is 0', async () => {
  const key = 'k2';
  const value = 'v2';
  const calls = [];

  const store = {
    async get(k) {
      calls.push(['get', k]);
      return 0;
    },
    async put(k, v) {
      calls.push(['put', k, v]);
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(calls, [
    ['get', key],
  ]);
});

test('saveOnce does not save when existing value is null', async () => {
  const key = 'k3';
  const value = 'v3';
  const calls = [];

  const store = {
    async get(k) {
      calls.push(['get', k]);
      return null;
    },
    async put(k, v) {
      calls.push(['put', k, v]);
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(calls, [
    ['get', key],
  ]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const key = 'k4';
  const value = 'v4';
  const getError = new Error('get failed');
  const calls = [];

  const store = {
    async get(k) {
      calls.push(['get', k]);
      throw getError;
    },
    async put(k, v) {
      calls.push(['put', k, v]);
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === getError,
  );

  assert.deepEqual(calls, [
    ['get', key],
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const key = 'k5';
  const value = 'v5';
  const putError = new Error('put failed');
  const calls = [];

  const store = {
    async get(k) {
      calls.push(['get', k]);
      return undefined;
    },
    async put(k, v) {
      calls.push(['put', k, v]);
      throw putError;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === putError,
  );

  assert.deepEqual(calls, [
    ['get', key],
    ['put', key, value],
  ]);
});
