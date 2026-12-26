import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

function gate() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('saveOnce saves when key is absent', async () => {
  const log = [];
  const pending = gate();

  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return pending.promise;
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(() => {
    settled = true;
  }, () => {
    settled = true;
  });

  try {
    await setImmediate();
    assert.equal(settled, false);
    assert.deepEqual(log, [
      ['get', 'key'],
      ['put', 'key', 'value'],
    ]);
  } finally {
    pending.resolve(undefined);
  }

  assert.equal(await operation, true);
});

test('saveOnce does not save when get returns 0', async () => {
  const log = [];

  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return 0;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce does not save when get returns null', async () => {
  const log = [];

  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return null;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const log = [];
  const expectedError = new Error('get failed');

  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      throw expectedError;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce propagates put rejection', async () => {
  const log = [];
  const expectedError = new Error('put failed');

  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      throw expectedError;
    },
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
