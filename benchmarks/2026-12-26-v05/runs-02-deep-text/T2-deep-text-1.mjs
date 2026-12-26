import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { saveOnce } from './subject.mjs';

test('absent: awaits get, awaits put exactly once, returns true', async () => {
  const key = 'k';
  const value = 42;
  const callLog = [];

  let releaseGet;
  const getGate = new Promise((resolve) => {
    releaseGet = resolve;
  });

  let releasePut;
  const putGate = new Promise((resolve) => {
    releasePut = resolve;
  });

  const store = {
    get: async (k) => {
      callLog.push(['get', k]);
      return getGate;
    },
    put: async (k, v) => {
      callLog.push(['put', k, v]);
      return putGate;
    },
  };

  const resultPromise = saveOnce(key, value, store);

  let settled = false;
  resultPromise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  await setImmediate();

  assert.deepEqual(callLog, [['get', key]]);
  assert.equal(settled, false);

  releaseGet();

  await setImmediate();

  assert.deepEqual(callLog, [['get', key], ['put', key, value]]);
  assert.equal(settled, false);

  releasePut();

  const result = await resultPromise;

  assert.equal(result, true);
  assert.deepEqual(callLog, [['get', key], ['put', key, value]]);
});

test('get returns 0: returns false without put', async () => {
  const key = 'k';
  const value = 42;
  const callLog = [];

  const store = {
    get: async (k) => {
      callLog.push(['get', k]);
      return 0;
    },
    put: async (k, v) => {
      callLog.push(['put', k, v]);
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(callLog, [['get', key]]);
});

test('get returns null: returns false without put', async () => {
  const key = 'k';
  const value = 42;
  const callLog = [];

  const store = {
    get: async (k) => {
      callLog.push(['get', k]);
      return null;
    },
    put: async (k, v) => {
      callLog.push(['put', k, v]);
    },
  };

  const result = await saveOnce(key, value, store);

  assert.equal(result, false);
  assert.deepEqual(callLog, [['get', key]]);
});

test('get rejects: propagates error and never put', async () => {
  const key = 'k';
  const value = 42;
  const callLog = [];
  const getError = new Error('get failed');

  const store = {
    get: async (k) => {
      callLog.push(['get', k]);
      throw getError;
    },
    put: async (k, v) => {
      callLog.push(['put', k, v]);
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === getError,
  );

  assert.deepEqual(callLog, [['get', key]]);
});

test('put rejects: propagates error', async () => {
  const key = 'k';
  const value = 42;
  const callLog = [];
  const putError = new Error('put failed');

  const store = {
    get: async (k) => {
      callLog.push(['get', k]);
      return undefined;
    },
    put: async (k, v) => {
      callLog.push(['put', k, v]);
      throw putError;
    },
  };

  await assert.rejects(
    () => saveOnce(key, value, store),
    (actual) => actual === putError,
  );

  assert.deepEqual(callLog, [['get', key], ['put', key, value]]);
});
