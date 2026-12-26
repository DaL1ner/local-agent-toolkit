import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

function gate() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function recordingMock(name, fn, log) {
  return async (...args) => {
    log.push([name, ...args]);
    return fn(...args);
  };
}

test('returns cached value when cache.get resolves to a non-undefined value', async () => {
  const log = [];
  const cache = {
    get: recordingMock('cache.get', async (key) => 'cached', log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 'cached');
  assert.deepEqual(log, [
    ['cache.get', 'key'],
  ]);
});

test('returns cached null when cache.get resolves to null', async () => {
  const log = [];
  const cache = {
    get: recordingMock('cache.get', async (key) => null, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
  ]);
});

test('returns cached zero when cache.get resolves to zero', async () => {
  const log = [];
  const cache = {
    get: recordingMock('cache.get', async (key) => 0, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
  ]);
});

test('awaits cache.get before calling fetcher on a cache miss', async () => {
  const log = [];
  const getGate = gate();
  const cache = {
    get: recordingMock('cache.get', async (key) => getGate.promise, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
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

  assert.deepEqual(log, [
    ['cache.get', 'key'],
  ]);
  assert.equal(settled, false);

  getGate.resolve(undefined);
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
});

test('awaits fetcher before calling cache.put on a cache miss', async () => {
  const log = [];
  const fetcherGate = gate();
  const cache = {
    get: recordingMock('cache.get', async (key) => undefined, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => fetcherGate.promise, log);

  const operation = loadOrFetch('key', cache, fetcher);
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

  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
  ]);
  assert.equal(settled, false);

  fetcherGate.resolve('fetched');
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
});

test('awaits cache.put before final settlement on a cache miss', async () => {
  const log = [];
  const putGate = gate();
  const cache = {
    get: recordingMock('cache.get', async (key) => undefined, log),
    put: recordingMock('cache.put', async () => putGate.promise, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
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

  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
  assert.equal(settled, false);

  putGate.resolve(undefined);
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
});

test('returns fetched null unchanged and stores null', async () => {
  const log = [];
  const cache = {
    get: recordingMock('cache.get', async (key) => undefined, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => null, log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', null],
  ]);
});

test('returns fetched zero unchanged and stores zero', async () => {
  const log = [];
  const cache = {
    get: recordingMock('cache.get', async (key) => undefined, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => 0, log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 0],
  ]);
});

test('propagates the same cache.get error and does not call fetcher or cache.put', async () => {
  const log = [];
  const expectedError = new Error('get failed');
  const cache = {
    get: recordingMock('cache.get', async (key) => {
      throw expectedError;
    }, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [
    ['cache.get', 'key'],
  ]);
});

test('propagates the same fetcher error and does not call cache.put', async () => {
  const log = [];
  const expectedError = new Error('fetch failed');
  const cache = {
    get: recordingMock('cache.get', async (key) => undefined, log),
    put: recordingMock('cache.put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => {
    throw expectedError;
  }, log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
  ]);
});

test('propagates the same cache.put error and does not settle successfully', async () => {
  const log = [];
  const expectedError = new Error('put failed');
  const cache = {
    get: recordingMock('cache.get', async (key) => undefined, log),
    put: recordingMock('cache.put', async () => {
      throw expectedError;
    }, log),
  };
  const fetcher = recordingMock('fetcher', async (key) => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
});
