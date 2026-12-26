import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

const key = 'record-key';
const value = 'record-value';

test('writes an absent key once and waits for put before returning true', async () => {
  const calls = [];
  let finishPut;
  const pendingPut = new Promise((resolve) => {
    finishPut = resolve;
  });
  const store = {
    async get(...args) {
      calls.push(['get', ...args]);
      return undefined;
    },
    async put(...args) {
      calls.push(['put', ...args]);
      await pendingPut;
    },
  };

  const result = saveOnce(key, value, store);
  let settled = false;
  const observeSettlement = () => {
    settled = true;
  };
  void result.then(observeSettlement, observeSettlement);

  const expectedCalls = [['get', key], ['put', key, value]];
  try {
    await setImmediate();
    assert.deepEqual(calls, expectedCalls);
    assert.equal(settled, false);
  } finally {
    finishPut();
  }

  assert.equal(await result, true);
  assert.deepEqual(calls, expectedCalls);
});

for (const existing of [0, null]) {
  test('returns false without writing an existing ' + existing, async () => {
    const calls = [];
    const store = {
      async get(...args) {
        calls.push(['get', ...args]);
        return existing;
      },
      async put(...args) {
        calls.push(['put', ...args]);
      },
    };

    assert.equal(await saveOnce(key, value, store), false);
    assert.deepEqual(calls, [['get', key]]);
  });
}

test('propagates the get rejection without writing', async () => {
  const calls = [];
  const error = new Error('get failed');
  const store = {
    async get(...args) {
      calls.push(['get', ...args]);
      throw error;
    },
    async put(...args) {
      calls.push(['put', ...args]);
    },
  };

  await assert.rejects(saveOnce(key, value, store), (actual) => actual === error);
  assert.deepEqual(calls, [['get', key]]);
});

test('propagates the put rejection after reading an absent key', async () => {
  const calls = [];
  const error = new Error('put failed');
  const store = {
    async get(...args) {
      calls.push(['get', ...args]);
      return undefined;
    },
    async put(...args) {
      calls.push(['put', ...args]);
      throw error;
    },
  };

  await assert.rejects(saveOnce(key, value, store), (actual) => actual === error);
  assert.deepEqual(calls, [['get', key], ['put', key, value]]);
});
