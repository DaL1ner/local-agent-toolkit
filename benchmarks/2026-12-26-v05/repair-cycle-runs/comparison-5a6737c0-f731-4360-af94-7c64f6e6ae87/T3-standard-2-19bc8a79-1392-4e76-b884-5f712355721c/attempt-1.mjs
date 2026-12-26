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

function recordingMock(name, log, result) {
  return function (...args) {
    log.push([name, ...args]);
    return result;
  };
}

test('returns cached value when cache.get resolves to a non-undefined value', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', log, Promise.resolve('cached')),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 'cached');
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('returns cached null when cache.get resolves to null', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', log, Promise.resolve(null)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('returns cached zero when cache.get resolves to zero', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', log, Promise.resolve(0)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['get', 'key'],
  ]);
});

test('fetches and stores when cache.get resolves to undefined', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('fetches and stores null when fetcher resolves to null', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve(null));

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', null],
  ]);
});

test('fetches and stores zero when fetcher resolves to zero', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve(0));

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 0],
  ]);
});

test('waits for cache.get before calling fetcher', async () => {
  const log = [];
  const pending = gate();
  const cache = {
    get: recordingMock('get', log, pending.promise),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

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

  try {
    await setImmediate();
    assert.deepEqual(log, [['get', 'key']]);
    assert.equal(settled, false);
  } finally {
    pending.resolve(undefined);
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('waits for fetcher before calling cache.put', async () => {
  const log = [];
  const pending = gate();
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, pending.promise);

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

  try {
    await setImmediate();
    assert.deepEqual(log, [
      ['get', 'key'],
      ['fetcher', 'key'],
    ]);
    assert.equal(settled, false);
  } finally {
    pending.resolve('fetched');
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('waits for cache.put before settling', async () => {
  const log = [];
  const pending = gate();
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, pending.promise),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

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

  try {
    await setImmediate();
    assert.deepEqual(log, [
      ['get', 'key'],
      ['fetcher', 'key'],
      ['put', 'key', 'fetched'],
    ]);
    assert.equal(settled, false);
  } finally {
    pending.resolve();
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('propagates the same error instance when cache.get rejects', async () => {
  const log = [];
  const expectedError = new Error('get failed');
  const cache = {
    get: recordingMock('get', log, Promise.reject(expectedError)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [['get', 'key']]);
});

test('propagates the same error instance when fetcher rejects', async () => {
  const log = [];
  const expectedError = new Error('fetch failed');
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, Promise.resolve()),
  };
  const fetcher = recordingMock('fetcher', log, Promise.reject(expectedError));

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
  ]);
});

test('propagates the same error instance when cache.put rejects', async () => {
  const log = [];
  const expectedError = new Error('put failed');
  const cache = {
    get: recordingMock('get', log, Promise.resolve(undefined)),
    put: recordingMock('put', log, Promise.reject(expectedError)),
  };
  const fetcher = recordingMock('fetcher', log, Promise.resolve('fetched'));

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});
