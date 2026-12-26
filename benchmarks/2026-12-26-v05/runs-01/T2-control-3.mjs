import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

function createStore({ getResult = undefined, getReject = null, putReject = null }) {
  const calls = [];

  const store = {
    async get(key) {
      calls.push(['get', key]);
      if (getReject) {
        throw getReject;
      }
      return getResult;
    },
    async put(key, value) {
      calls.push(['put', key, value]);
      if (putReject) {
        throw putReject;
      }
    },
  };

  return { store, calls };
}

test('saveOnce saves once when key is absent', async () => {
  const key = 'key';
  const value = 'value';
  const { store, calls } = createStore({ getResult: undefined });

  const result = await saveOnce(key, value, store);

  assert.equal(result, true);
  assert.deepEqual(calls, [
    ['get', key],
    ['put', key, value],
  ]);
});

test('saveOnce does not save when get returns 0', async () => {
  const key = 'key';
  const value = 'value';
  const { store, calls } = createStore({ getResult: 0 });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(calls, [
    ['get', key],
  ]);
});

test('saveOnce does not save when get returns null', async () => {
  const key = 'key';
  const value = 'value';
  const { store, calls } = createStore({ getResult: null });

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(calls, [
    ['get', key],
  ]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const key = 'key';
  const value = 'value';
  const getError = new Error('get failed');
  const { store, calls } = createStore({ getReject: getError });

  await assert.rejects(saveOnce(key, value, store), getError);

  assert.deepEqual(calls, [
    ['get', key],
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const key = 'key';
  const value = 'value';
  const putError = new Error('put failed');
  const { store, calls } = createStore({ getResult: undefined, putReject: putError });

  await assert.rejects(saveOnce(key, value, store), putError);

  assert.deepEqual(calls, [
    ['get', key],
    ['put', key, value],
  ]);
});
