import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce: absent key -> put exactly once, returns true', async () => {
  const getCalls = [];
  const putCalls = [];
  const store = {
    async get(key) {
      getCalls.push(key);
      return undefined;
    },
    async put(key, value) {
      putCalls.push([key, value]);
    },
  };

  const result = await saveOnce('k1', 'v1', store);

  assert.equal(result, true);
  assert.deepEqual(getCalls, ['k1']);
  assert.deepEqual(putCalls, [['k1', 'v1']]);
});

test('saveOnce: get returns 0 -> returns false, no put', async () => {
  const getCalls = [];
  const putCalls = [];
  const store = {
    async get(key) {
      getCalls.push(key);
      return 0;
    },
    async put(key, value) {
      putCalls.push([key, value]);
    },
  };

  const result = await saveOnce('k2', 'v2', store);

  assert.equal(result, false);
  assert.deepEqual(getCalls, ['k2']);
  assert.deepEqual(putCalls, []);
});

test('saveOnce: get returns null -> returns false, no put', async () => {
  const getCalls = [];
  const putCalls = [];
  const store = {
    async get(key) {
      getCalls.push(key);
      return null;
    },
    async put(key, value) {
      putCalls.push([key, value]);
    },
  };

  const result = await saveOnce('k3', 'v3', store);

  assert.equal(result, false);
  assert.deepEqual(getCalls, ['k3']);
  assert.deepEqual(putCalls, []);
});

test('saveOnce: get rejects -> propagates error, never put', async () => {
  const getCalls = [];
  const putCalls = [];
  const store = {
    async get(key) {
      getCalls.push(key);
      throw new Error('get failed');
    },
    async put(key, value) {
      putCalls.push([key, value]);
    },
  };

  await assert.rejects(
    () => saveOnce('k4', 'v4', store),
    assert.match(/get failed/)
  );

  assert.deepEqual(getCalls, ['k4']);
  assert.deepEqual(putCalls, []);
});

test('saveOnce: put rejects -> propagates error', async () => {
  const getCalls = [];
  const putCalls = [];
  const store = {
    async get(key) {
      getCalls.push(key);
      return undefined;
    },
    async put(key, value) {
      putCalls.push([key, value]);
      throw new Error('put failed');
    },
  };

  await assert.rejects(
    () => saveOnce('k5', 'v5', store),
    assert.match(/put failed/)
  );

  assert.deepEqual(getCalls, ['k5']);
  assert.deepEqual(putCalls, [['k5', 'v5']]);
});