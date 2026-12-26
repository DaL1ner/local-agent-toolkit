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
  const key = 'key';
  const log = [];
  const pendingGet = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => undefined, log);

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pendingGet.resolve(42);
  const result = await operation;

  assert.equal(result, 42);
  assert.deepEqual(log, [['get', key]]);
});

test('returns cached null when cache.get resolves to null', async () => {
  const key = 'key';
  const log = [];
  const pendingGet = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => undefined, log);

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pendingGet.resolve(null);
  const result = await operation;

  assert.equal(result, null);
  assert.deepEqual(log, [['get', key]]);
});

test('returns cached zero when cache.get resolves to zero', async () => {
  const key = 'key';
  const log = [];
  const pendingGet = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => undefined, log);

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pendingGet.resolve(0);
  const result = await operation;

  assert.equal(result, 0);
  assert.deepEqual(log, [['get', key]]);
});

test('fetches and stores when cache.get resolves to undefined', async () => {
  const key = 'key';
  const log = [];
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => pendingPut.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => pendingFetch.promise, log);

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pendingGet.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key]]);
  assert.equal(settled, false);

  pendingFetch.resolve('fetched');
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, 'fetched']]);
  assert.equal(settled, false);

  pendingPut.resolve(undefined);
  const result = await operation;

  assert.equal(result, 'fetched');
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, 'fetched']]);
});

test('fetches and stores null when fetcher resolves to null', async () => {
  const key = 'key';
  const log = [];
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => pendingPut.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => pendingFetch.promise, log);

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pendingGet.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key]]);
  assert.equal(settled, false);

  pendingFetch.resolve(null);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, null]]);
  assert.equal(settled, false);

  pendingPut.resolve(undefined);
  const result = await operation;

  assert.equal(result, null);
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, null]]);
});

test('fetches and stores zero when fetcher resolves to zero', async () => {
  const key = 'key';
  const log = [];
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => pendingPut.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => pendingFetch.promise, log);

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);
  assert.equal(settled, false);

  pendingGet.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key]]);
  assert.equal(settled, false);

  pendingFetch.resolve(0);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, 0]]);
  assert.equal(settled, false);

  pendingPut.resolve(undefined);
  const result = await operation;

  assert.equal(result, 0);
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, 0]]);
});

test('propagates the same error instance when cache.get rejects', async () => {
  const key = 'key';
  const log = [];
  const expectedError = new Error('get failed');
  const pendingGet = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => undefined, log);

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);

  pendingGet.reject(expectedError);
  await check;

  assert.deepEqual(log, [['get', key]]);
});

test('propagates the same error instance when fetcher rejects', async () => {
  const key = 'key';
  const log = [];
  const expectedError = new Error('fetch failed');
  const pendingGet = gate();
  const pendingFetch = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', async () => pendingFetch.promise, log);

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  pendingGet.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key]]);

  pendingFetch.reject(expectedError);
  await check;

  assert.deepEqual(log, [['get', key], ['fetcher', key]]);
});

test('propagates the same error instance when cache.put rejects', async () => {
  const key = 'key';
  const log = [];
  const expectedError = new Error('put failed');
  const pendingGet = gate();
  const pendingFetch = gate();
  const pendingPut = gate();

  const cache = {
    get: recordingMock('get', async () => pendingGet.promise, log),
    put: recordingMock('put', async () => pendingPut.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => pendingFetch.promise, log);

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  pendingGet.resolve(undefined);
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key]]);

  pendingFetch.resolve('fetched');
  await setImmediate();
  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, 'fetched']]);

  pendingPut.reject(expectedError);
  await check;

  assert.deepEqual(log, [['get', key], ['fetcher', key], ['put', key, 'fetched']]);
});
