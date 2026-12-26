import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import * as subjectModule from './subject.mjs';

const saveOnce = subjectModule.saveOnce ?? subjectModule.default;

test('absent: awaits get, then calls put exactly once and returns true', async () => {
  const log = [];
  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return getPromise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  resolveGet(undefined);

  assert.equal(await operation, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('zero: get returns 0, returns false and never calls put', async () => {
  const log = [];
  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return getPromise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  resolveGet(0);

  assert.equal(await operation, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('null: get returns null, returns false and never calls put', async () => {
  const log = [];
  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return getPromise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  resolveGet(null);

  assert.equal(await operation, false);
  assert.deepEqual(log, [['get', 'key']]);
});

test('get rejection: propagates the original error and never calls put', async () => {
  const log = [];
  const expectedError = new Error('get failed');
  let rejectGet;
  const getPromise = new Promise((_, reject) => {
    rejectGet = reject;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return getPromise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  rejectGet(expectedError);

  await assert.rejects(operation, (actual) => actual === expectedError);
  assert.deepEqual(log, [['get', 'key']]);
});

test('put rejection: propagates the original error after get returns undefined', async () => {
  const log = [];
  const expectedError = new Error('put failed');
  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  const store = {
    get: async (key) => {
      log.push(['get', key]);
      return getPromise;
    },
    put: async (key, value) => {
      log.push(['put', key, value]);
      throw expectedError;
    },
  };

  const operation = saveOnce('key', 'value', store);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();
  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  resolveGet(undefined);

  await assert.rejects(operation, (actual) => actual === expectedError);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});
