import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

test('saveOnce saves when the key is absent', async () => {
  const log = [];
  let resolvePut;
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      return putPromise;
    },
  };

  const operation = saveOnce('k', 'v', store);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  try {
    await setImmediate();
    assert.equal(settled, false);
    assert.deepEqual(log, [
      ['get', 'k'],
      ['put', 'k', 'v'],
    ]);
  } finally {
    resolvePut();
  }

  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', 'k'],
    ['put', 'k', 'v'],
  ]);
});

test('saveOnce does not save when the existing value is 0', async () => {
  const log = [];

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return 0;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const result = await saveOnce('k', 'v', store);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', 'k']]);
});

test('saveOnce does not save when the existing value is null', async () => {
  const log = [];

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return null;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const result = await saveOnce('k', 'v', store);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', 'k']]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const log = [];
  const expectedError = new Error('get failed');

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      throw expectedError;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  await assert.rejects(
    () => saveOnce('k', 'v', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [['get', 'k']]);
});

test('saveOnce propagates put rejection', async () => {
  const log = [];
  const expectedError = new Error('put failed');

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      throw expectedError;
    },
  };

  await assert.rejects(
    () => saveOnce('k', 'v', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [
    ['get', 'k'],
    ['put', 'k', 'v'],
  ]);
});
