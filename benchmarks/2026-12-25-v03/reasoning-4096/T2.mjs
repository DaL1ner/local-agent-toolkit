import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

function createStore({ get, put }) {
  const calls = [];

  return {
    calls,
    get: async (...args) => {
      calls.push(['get', ...args]);
      return get(...args);
    },
    put: async (...args) => {
      calls.push(['put', ...args]);
      return put(...args);
    },
  };
}

test('saveOnce saves when get returns undefined', async () => {
  const store = createStore({
    get: () => undefined,
    put: () => undefined,
  });

  const result = await saveOnce('k', 42, store);

  assert.equal(result, true);
  assert.deepEqual(store.calls, [
    ['get', 'k'],
    ['put', 'k', 42],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const store = createStore({
    get: () => 0,
    put: () => {
      throw new Error('put should not be called');
    },
  });

  const result = await saveOnce('k', 42, store);

  assert.equal(result, false);
  assert.deepEqual(store.calls, [
    ['get', 'k'],
  ]);
});

test('saveOnce does not save when get returns null', async () => {
  const store = createStore({
    get: () => null,
    put: () => {
      throw new Error('put should not be called');
    },
  });

  const result = await saveOnce('k', 42, store);

  assert.equal(result, false);
  assert.deepEqual(store.calls, [
    ['get', 'k'],
  ]);
});

test('saveOnce propagates get rejection and never calls put', async () => {
  const store = createStore({
    get: () => Promise.reject(new Error('get failed')),
    put: () => {
      throw new Error('put should not be called');
    },
  });

  await assert.rejects(
    saveOnce('k', 42, store),
    (err) => err instanceof Error && err.message === 'get failed',
  );

  assert.deepEqual(store.calls, [
    ['get', 'k'],
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const store = createStore({
    get: () => undefined,
    put: () => Promise.reject(new Error('put failed')),
  });

  await assert.rejects(
    saveOnce('k', 42, store),
    (err) => err instanceof Error && err.message === 'put failed',
  );

  assert.deepEqual(store.calls, [
    ['get', 'k'],
    ['put', 'k', 42],
  ]);
});