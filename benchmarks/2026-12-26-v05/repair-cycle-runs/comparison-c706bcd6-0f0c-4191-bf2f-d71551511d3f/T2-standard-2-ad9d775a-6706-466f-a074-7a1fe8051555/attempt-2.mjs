import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveOnce } from './subject.mjs';

test('saveOnce saves when absent and returns true', async () => {
  const log = [];
  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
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
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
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
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, false);
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('saveOnce propagates get rejection and never puts', async () => {
  const expectedError = new Error('get failed');
  const log = [];
  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      throw expectedError;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
    },
  };

  await assert.rejects(
    () => saveOnce('key', 'value', store),
    (actual) => actual === expectedError,
  );

  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('saveOnce propagates put rejection', async () => {
  const expectedError = new Error('put failed');
  const log = [];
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

test('saveOnce does not pass extra arguments to get', async () => {
  const log = [];
  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce does not pass extra arguments to put', async () => {
  const log = [];
  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
    },
  };

  const result = await saveOnce('key', 'value', store);

  assert.equal(result, true);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);
});

test('saveOnce awaits put before returning', async () => {
  const log = [];
  let resolvePut;
  const putPending = new Promise((resolve) => {
    resolvePut = resolve;
  });

  const store = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return putPending;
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

  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['put', 'key', 'value'],
  ]);

  resolvePut();

  assert.equal(await operation, true);
});
