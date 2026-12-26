import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

function makeStore({ getResult, getError, putResult, putError }) {
  const calls = [];

  const store = {
    async get(key) {
      calls.push({ method: 'get', args: [key] });
      if (getError) throw getError;
      return getResult;
    },
    async put(key, value) {
      calls.push({ method: 'put', args: [key, value] });
      if (putError) throw putError;
      return putResult;
    },
  };

  return { store, calls };
}

test('saveOnce saves when key is absent', async () => {
  const key = 'k';
  const value = 42;
  const { store, calls } = makeStore({ getResult: undefined, putResult: undefined });

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(calls, [
    { method: 'get', args: [key] },
    { method: 'put', args: [key, value] },
  ]);
});

test('saveOnce does not save when existing value is 0', async () => {
  const key = 'k';
  const value = 42;
  const { store, calls } = makeStore({ getResult: 0 });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(calls, [
    { method: 'get', args: [key] },
  ]);
});

test('saveOnce does not save when existing value is null', async () => {
  const key = 'k';
  const value = 42;
  const { store, calls } = makeStore({ getResult: null });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(calls, [
    { method: 'get', args: [key] },
  ]);
});

test('saveOnce propagates get rejection and never calls put', async () => {
  const key = 'k';
  const value = 42;
  const getError = new Error('get failed');
  const { store, calls } = makeStore({ getError });

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === getError,
  );

  assert.deepEqual(calls, [
    { method: 'get', args: [key] },
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const key = 'k';
  const value = 42;
  const putError = new Error('put failed');
  const { store, calls } = makeStore({ getResult: undefined, putError });

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === putError,
  );

  assert.deepEqual(calls, [
    { method: 'get', args: [key] },
    { method: 'put', args: [key, value] },
  ]);
});
