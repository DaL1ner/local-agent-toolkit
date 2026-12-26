import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

function makeStore({ get, put }) {
  const getCalls = [];
  const putCalls = [];
  const events = [];

  return {
    store: {
      async get(key) {
        getCalls.push(key);
        events.push('get');
        return get(key);
      },
      async put(key, value) {
        putCalls.push([key, value]);
        events.push('put');
        return put(key, value);
      }
    },
    getCalls,
    putCalls,
    events,
  };
}

test('saves once when key is absent and awaits put', async () => {
  const key = 'key';
  const value = 42;

  let releasePut;
  const putPromise = new Promise((resolve) => {
    releasePut = resolve;
  });

  const { store, getCalls, putCalls, events } = makeStore({
    get: async () => undefined,
    put: async () => putPromise,
  });

  const resultPromise = saveOnce(key, value, store);

  let settled = false;
  resultPromise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();

  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, [[key, value]]);
  assert.deepEqual(events, ['get', 'put']);
  assert.equal(settled, false);

  releasePut();

  assert.equal(await resultPromise, true);
});

test('does not put when get returns 0', async () => {
  const key = 'key';
  const value = 42;

  const { store, getCalls, putCalls, events } = makeStore({
    get: async () => 0,
    put: async () => {
      throw new Error('put should not be called');
    },
  });

  assert.equal(await saveOnce(key, value, store), false);
  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(events, ['get']);
});

test('does not put when get returns null', async () => {
  const key = 'key';
  const value = 42;

  const { store, getCalls, putCalls, events } = makeStore({
    get: async () => null,
    put: async () => {
      throw new Error('put should not be called');
    },
  });

  assert.equal(await saveOnce(key, value, store), false);
  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(events, ['get']);
});

test('propagates get rejection and never puts', async () => {
  const key = 'key';
  const value = 42;
  const expectedError = new Error('get failed');

  const { store, getCalls, putCalls, events } = makeStore({
    get: async () => {
      throw expectedError;
    },
    put: async () => {
      throw new Error('put should not be called');
    },
  });

  await assert.rejects(
    () => saveOnce(key, value, store),
    (err) => err === expectedError
  );

  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, []);
  assert.deepEqual(events, ['get']);
});

test('propagates put rejection after get returns undefined', async () => {
  const key = 'key';
  const value = 42;
  const expectedError = new Error('put failed');

  const { store, getCalls, putCalls, events } = makeStore({
    get: async () => undefined,
    put: async () => {
      throw expectedError;
    },
  });

  await assert.rejects(
    () => saveOnce(key, value, store),
    (err) => err === expectedError
  );

  assert.deepEqual(getCalls, [[key]]);
  assert.deepEqual(putCalls, [[key, value]]);
  assert.deepEqual(events, ['get', 'put']);
});
