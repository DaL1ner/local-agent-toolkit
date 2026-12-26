import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

test('saveOnce: absent key awaits put once and returns true', async () => {
  const log = [];
  let resolvePut;
  const putPending = new Promise((resolve) => {
    resolvePut = resolve;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return undefined;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      return putPending;
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(
    () => { settled = true; },
    () => { settled = true; }
  );

  await setImmediate();

  assert.deepEqual(log, [['get', 'key'], ['put', 'key', 'value']]);
  assert.equal(settled, false);

  resolvePut(true);
  assert.equal(await operation, true);
});

test('saveOnce: get returns 0 returns false without put', async () => {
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

  assert.equal(await saveOnce('key', 'value', store), false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce: get returns null returns false without put', async () => {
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

  assert.equal(await saveOnce('key', 'value', store), false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce: get rejection propagates error and never puts', async () => {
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
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError
  );
  assert.deepEqual(log, [['get', 'key']]);
});

test('saveOnce: put rejection propagates error', async () => {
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
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError
  );
  assert.deepEqual(log, [['get', 'key'], ['put', 'key', 'value']]);
});
