import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

function createStore({ get, put }) {
  const callLog = [];

  const store = {
    async get(key) {
      callLog.push({ method: 'get', args: [key] });
      return get(key);
    },
    async put(key, value) {
      callLog.push({ method: 'put', args: [key, value] });
      return put(key, value);
    },
  };

  return { store, callLog };
}

test('saveOnce saves when key is absent', async () => {
  const key = 'key';
  const value = 'value';

  const { store, callLog } = createStore({
    get: () => undefined,
    put: () => undefined,
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(callLog, [
    { method: 'get', args: [key] },
    { method: 'put', args: [key, value] },
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const key = 'key';
  const value = 'value';

  const { store, callLog } = createStore({
    get: () => 0,
    put: () => undefined,
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(callLog, [
    { method: 'get', args: [key] },
  ]);
});

test('saveOnce does not save when get returns null', async () => {
  const key = 'key';
  const value = 'value';

  const { store, callLog } = createStore({
    get: () => null,
    put: () => undefined,
  });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(callLog, [
    { method: 'get', args: [key] },
  ]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const key = 'key';
  const value = 'value';
  const getError = new Error('get failed');

  const { store, callLog } = createStore({
    get: () => Promise.reject(getError),
    put: () => undefined,
  });

  await assert.rejects(saveOnce(key, value, store), getError);

  assert.deepEqual(callLog, [
    { method: 'get', args: [key] },
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const key = 'key';
  const value = 'value';
  const putError = new Error('put failed');

  const { store, callLog } = createStore({
    get: () => undefined,
    put: () => Promise.reject(putError),
  });

  await assert.rejects(saveOnce(key, value, store), putError);

  assert.deepEqual(callLog, [
    { method: 'get', args: [key] },
    { method: 'put', args: [key, value] },
  ]);
});
