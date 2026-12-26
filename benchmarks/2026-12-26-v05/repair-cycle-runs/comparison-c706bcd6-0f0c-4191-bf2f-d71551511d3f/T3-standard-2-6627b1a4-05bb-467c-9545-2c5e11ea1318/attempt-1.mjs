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

function makeCache(getImpl, putImpl, log) {
  return {
    get: recordingMock('get', getImpl, log),
    put: recordingMock('put', putImpl, log),
  };
}

function makeFetcher(fetcherImpl, log) {
  return recordingMock('fetcher', fetcherImpl, log);
}

test('returns cached null and does not call fetcher or put', async () => {
  const log = [];
  const cache = makeCache(async () => null, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [['get', 'key']]);
});

test('returns cached zero and does not call fetcher or put', async () => {
  const log = [];
  const cache = makeCache(async () => 0, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [['get', 'key']]);
});

test('returns cached object unchanged and does not call fetcher or put', async () => {
  const cached = { value: 1 };
  const log = [];
  const cache = makeCache(async () => cached, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, cached);
  assert.deepEqual(log, [['get', 'key']]);
});

test('fetches undefined cache value, stores it, and returns it', async () => {
  const log = [];
  const cache = makeCache(async () => undefined, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('fetches undefined cache value, stores null, and returns null', async () => {
  const log = [];
  const cache = makeCache(async () => undefined, async () => undefined, log);
  const fetcher = makeFetcher(async () => null, log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', null],
  ]);
});

test('fetches undefined cache value, stores zero, and returns zero', async () => {
  const log = [];
  const cache = makeCache(async () => undefined, async () => undefined, log);
  const fetcher = makeFetcher(async () => 0, log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 0],
  ]);
});

test('propagates the same error from cache.get and does not call fetcher or put', async () => {
  const expectedError = new Error('get failed');
  const log = [];
  const cache = makeCache(async () => {
    throw expectedError;
  }, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  await assert.rejects(
    () => loadOrFetch('key', cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [['get', 'key']]);
});

test('propagates the same error from fetcher and does not call put', async () => {
  const expectedError = new Error('fetcher failed');
  const log = [];
  const cache = makeCache(async () => undefined, async () => undefined, log);
  const fetcher = makeFetcher(async () => {
    throw expectedError;
  }, log);

  await assert.rejects(
    () => loadOrFetch('key', cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
  ]);
});

test('propagates the same error from cache.put and does not return a value', async () => {
  const expectedError = new Error('put failed');
  const log = [];
  const cache = makeCache(async () => undefined, async () => {
    throw expectedError;
  }, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  await assert.rejects(
    () => loadOrFetch('key', cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('awaits cache.get before calling fetcher', async () => {
  const log = [];
  const getGate = gate();
  const cache = makeCache(async () => getGate.promise, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  try {
    await setImmediate();
    assert.equal(settled, false);
    assert.deepEqual(log, [['get', 'key']]);
  } finally {
    getGate.resolve(undefined);
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('awaits fetcher before calling cache.put', async () => {
  const log = [];
  const fetcherGate = gate();
  const cache = makeCache(async () => undefined, async () => undefined, log);
  const fetcher = makeFetcher(async () => fetcherGate.promise, log);

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  try {
    await setImmediate();
    assert.equal(settled, false);
    assert.deepEqual(log, [
      ['get', 'key'],
      ['fetcher', 'key'],
    ]);
  } finally {
    fetcherGate.resolve('fetched');
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('awaits cache.put before final settlement', async () => {
  const log = [];
  const putGate = gate();
  const cache = makeCache(async () => undefined, async () => putGate.promise, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  try {
    await setImmediate();
    assert.equal(settled, false);
    assert.deepEqual(log, [
      ['get', 'key'],
      ['fetcher', 'key'],
      ['put', 'key', 'fetched'],
    ]);
  } finally {
    putGate.resolve(undefined);
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('awaits a rejected cache.get before final rejection', async () => {
  const expectedError = new Error('get failed');
  const log = [];
  const getGate = gate();
  const cache = makeCache(async () => getGate.promise, async () => undefined, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError
  );
  check.catch(() => {});

  try {
    await setImmediate();
    assert.deepEqual(log, [['get', 'key']]);
  } finally {
    getGate.reject(expectedError);
  }

  await check;
});

test('awaits a rejected fetcher before final rejection', async () => {
  const expectedError = new Error('fetcher failed');
  const log = [];
  const fetcherGate = gate();
  const cache = makeCache(async () => undefined, async () => undefined, log);
  const fetcher = makeFetcher(async () => fetcherGate.promise, log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError
  );
  check.catch(() => {});

  try {
    await setImmediate();
    assert.deepEqual(log, [
      ['get', 'key'],
      ['fetcher', 'key'],
    ]);
  } finally {
    fetcherGate.reject(expectedError);
  }

  await check;
});

test('awaits a rejected cache.put before final rejection', async () => {
  const expectedError = new Error('put failed');
  const log = [];
  const putGate = gate();
  const cache = makeCache(async () => undefined, async () => putGate.promise, log);
  const fetcher = makeFetcher(async () => 'fetched', log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError
  );
  check.catch(() => {});

  try {
    await setImmediate();
    assert.deepEqual(log, [
      ['get', 'key'],
      ['fetcher', 'key'],
      ['put', 'key', 'fetched'],
    ]);
  } finally {
    putGate.reject(expectedError);
  }

  await check;
});
