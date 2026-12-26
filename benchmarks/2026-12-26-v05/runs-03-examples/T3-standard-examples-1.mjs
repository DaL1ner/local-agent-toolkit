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

test('returns cached value when cache.get returns a non-undefined value', async () => {
  const key = 'k1';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];

  const cache = {
    get: recordingMock('get', async (k) => 'cached', getLog),
    put: recordingMock('put', async () => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async () => 'fetched', fetcherLog);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'cached');
  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(putLog, []);
  assert.deepEqual(fetcherLog, []);
});

test('returns null from cache.get without calling fetcher or cache.put', async () => {
  const key = 'k2';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];

  const cache = {
    get: recordingMock('get', async (k) => null, getLog),
    put: recordingMock('put', async () => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async () => 'fetched', fetcherLog);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(putLog, []);
  assert.deepEqual(fetcherLog, []);
});

test('returns 0 from cache.get without calling fetcher or cache.put', async () => {
  const key = 'k3';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];

  const cache = {
    get: recordingMock('get', async (k) => 0, getLog),
    put: recordingMock('put', async () => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async () => 'fetched', fetcherLog);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(putLog, []);
  assert.deepEqual(fetcherLog, []);
});

test('fetches and stores when cache.get returns undefined', async () => {
  const key = 'k4';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async (k, v) => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => 'fetched', fetcherLog);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'fetched');
  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, [['put', key, 'fetched']]);
});

test('stores and returns null fetched value', async () => {
  const key = 'k5';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async (k, v) => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => null, fetcherLog);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, [['put', key, null]]);
});

test('stores and returns 0 fetched value', async () => {
  const key = 'k6';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async (k, v) => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => 0, fetcherLog);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, [['put', key, 0]]);
});

test('awaits cache.get before calling fetcher', async () => {
  const key = 'k7';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];
  const getGate = gate();

  const cache = {
    get: recordingMock('get', async (k) => getGate.promise, getLog),
    put: recordingMock('put', async () => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => 'fetched', fetcherLog);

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

  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  getGate.resolve(undefined);

  assert.equal(await operation, 'fetched');
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, [['put', key, 'fetched']]);
});

test('awaits fetcher before calling cache.put', async () => {
  const key = 'k8';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];
  const fetcherGate = gate();

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async (k, v) => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => fetcherGate.promise, fetcherLog);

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

  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, []);
  assert.equal(settled, false);

  fetcherGate.resolve('fetched');

  assert.equal(await operation, 'fetched');
  assert.deepEqual(putLog, [['put', key, 'fetched']]);
});

test('awaits cache.put before final settlement', async () => {
  const key = 'k9';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];
  const putGate = gate();

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async (k, v) => putGate.promise, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => 'fetched', fetcherLog);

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

  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, [['put', key, 'fetched']]);
  assert.equal(settled, false);

  putGate.resolve(undefined);

  assert.equal(await operation, 'fetched');
});

test('propagates the same error instance when cache.get rejects', async () => {
  const key = 'k10';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];
  const expectedError = new Error('get failed');

  const cache = {
    get: recordingMock('get', async (k) => {
      throw expectedError;
    }, getLog),
    put: recordingMock('put', async () => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => 'fetched', fetcherLog);

  await assert.rejects(
    () => loadOrFetch(key, cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('propagates the same error instance when fetcher rejects', async () => {
  const key = 'k11';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];
  const expectedError = new Error('fetcher failed');

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async () => undefined, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => {
    throw expectedError;
  }, fetcherLog);

  await assert.rejects(
    () => loadOrFetch(key, cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, []);
});

test('propagates the same error instance when cache.put rejects', async () => {
  const key = 'k12';
  const getLog = [];
  const putLog = [];
  const fetcherLog = [];
  const expectedError = new Error('put failed');

  const cache = {
    get: recordingMock('get', async (k) => undefined, getLog),
    put: recordingMock('put', async (k, v) => {
      throw expectedError;
    }, putLog),
  };
  const fetcher = recordingMock('fetcher', async (k) => 'fetched', fetcherLog);

  await assert.rejects(
    () => loadOrFetch(key, cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(getLog, [['get', key]]);
  assert.deepEqual(fetcherLog, [['fetcher', key]]);
  assert.deepEqual(putLog, [['put', key, 'fetched']]);
});
