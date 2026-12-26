import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

function makeStore({ getReturn, getReject, putReturn, putReject }) {
  const calls = [];

  const get = async (...args) => {
    calls.push(['get', ...args]);
    if (getReject) throw getReject;
    return getReturn;
  };

  const put = async (...args) => {
    calls.push(['put', ...args]);
    if (putReject) throw putReject;
    return putReturn;
  };

  return { get, put, calls };
}

test('saveOnce saves once and awaits put when key is absent', async () => {
  let finishPut;
  const putReturn = new Promise((resolve) => {
    finishPut = resolve;
  });
  const store = makeStore({ getReturn: undefined, putReturn });
  const result = saveOnce('key', 'value', store);
  const stillPending = Symbol('still pending');

  try {
    assert.equal(
      await Promise.race([
        result,
        new Promise((resolve) => setImmediate(resolve, stillPending)),
      ]),
      stillPending,
    );
    assert.deepEqual(store.calls, [
      ['get', 'key'],
      ['put', 'key', 'value'],
    ]);
  } finally {
    finishPut();
  }

  assert.equal(await result, true);
  assert.deepEqual(store.calls, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not put when get returns 0', async () => {
  const store = makeStore({ getReturn: 0 });
  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(store.calls, [
    ['get', 'key'],
  ]);
});

test('saveOnce does not put when get returns null', async () => {
  const store = makeStore({ getReturn: null });
  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(store.calls, [
    ['get', 'key'],
  ]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const getError = new Error('get failed');
  const store = makeStore({ getReject: getError });

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (error) => error === getError,
  );

  assert.deepEqual(store.calls, [
    ['get', 'key'],
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const putError = new Error('put failed');
  const store = makeStore({ getReturn: undefined, putReject: putError });

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (error) => error === putError,
  );

  assert.deepEqual(store.calls, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
