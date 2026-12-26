import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

test('absent: awaits get, then awaits put exactly once and returns true', async () => {
  const key = 'k';
  const value = 'v';
  const order = [];

  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  let resolvePut;
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });

  const store = {
    async get(...args) {
      order.push(['get', ...args]);
      return getPromise;
    },
    async put(...args) {
      order.push(['put', ...args]);
      return putPromise;
    },
  };

  const operation = saveOnce(key, value, store);
  operation.catch(() => {});

  await setImmediate();
  assert.deepEqual(order, [['get', key]]);

  resolveGet(undefined);
  await setImmediate();
  assert.deepEqual(order, [['get', key], ['put', key, value]]);

  resolvePut(undefined);
  const result = await operation;

  assert.equal(result, true);
  assert.deepEqual(order, [['get', key], ['put', key, value]]);
});

test('get returns 0: returns false without put', async () => {
  const key = 'k';
  const value = 'v';
  const order = [];

  const store = {
    async get(...args) {
      order.push(['get', ...args]);
      return 0;
    },
    async put(...args) {
      order.push(['put', ...args]);
      return undefined;
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(order, [['get', key]]);
});

test('get returns null: returns false without put', async () => {
  const key = 'k';
  const value = 'v';
  const order = [];

  const store = {
    async get(...args) {
      order.push(['get', ...args]);
      return null;
    },
    async put(...args) {
      order.push(['put', ...args]);
      return undefined;
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(order, [['get', key]]);
});

test('get rejects: propagates original error and never puts', async () => {
  const key = 'k';
  const value = 'v';
  const order = [];
  const expectedError = new Error('get failed');

  const store = {
    async get(...args) {
      order.push(['get', ...args]);
      throw expectedError;
    },
    async put(...args) {
      order.push(['put', ...args]);
      return undefined;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError
  );

  assert.deepEqual(order, [['get', key]]);
});

test('put rejects: propagates original error', async () => {
  const key = 'k';
  const value = 'v';
  const order = [];
  const expectedError = new Error('put failed');

  const store = {
    async get(...args) {
      order.push(['get', ...args]);
      return undefined;
    },
    async put(...args) {
      order.push(['put', ...args]);
      throw expectedError;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === expectedError
  );

  assert.deepEqual(order, [['get', key], ['put', key, value]]);
});
