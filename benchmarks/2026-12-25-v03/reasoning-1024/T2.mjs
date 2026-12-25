import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

function makeStore({ get, put }) {
  const calls = [];

  const store = {
    get: async (key) => {
      calls.push(['get', key]);
      return get(key);
    },
    put: async (key, value) => {
      calls.push(['put', key, value]);
      return put(key, value);
    },
    calls,
  };

  return store;
}

test('saveOnce saves when absent and returns true', async () => {
  const key = 'k1';
  const value = 'v1';

  const store = makeStore({
    get: async () => undefined,
    put: async () => undefined,
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(store.calls, [
    ['get', key],
    ['put', key, value],
  ]);
});

test('saveOnce does not save when get returns 0 and returns false', async () => {
  const key = 'k2';
  const value = 'v2';

  const store = makeStore({
    get: async () => 0,
    put: async () => {
      throw new Error('put should not be called');
    },
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(store.calls, [
    ['get', key],
  ]);
});

test('saveOnce does not save when get returns null and returns false', async () => {
  const key = 'k3';
  const value = 'v3';

  const store = makeStore({
    get: async () => null,
    put: async () => {
      throw new Error('put should not be called');
    },
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(store.calls, [
    ['get', key],
  ]);
});

test('saveOnce propagates get rejection and never calls put', async () => {
  const key = 'k4';
  const value = 'v4';
  const getError = new Error('get failed');

  const store = makeStore({
    get: async () => {
      throw getError;
    },
    put: async () => {
      throw new Error('put should not be called');
    },
  });

  await assert.rejects(
    () => saveOnce(key, value, store),
    getError,
  );

  assert.deepEqual(store.calls, [
    ['get', key],
  ]);
});

test('saveOnce propagates put rejection after get returns undefined', async () => {
  const key = 'k5';
  const value = 'v5';
  const putError = new Error('put failed');

  const store = makeStore({
    get: async () => undefined,
    put: async () => {
      throw putError;
    },
  });

  await assert.rejects(
    () => saveOnce(key, value, store),
    putError,
  );

  assert.deepEqual(store.calls, [
    ['get', key],
    ['put', key, value],
  ]);
});