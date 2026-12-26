import { test } from 'node:test';
import assert from 'node:assert/strict';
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
  return (...args) => {
    log.push([name, ...args]);
    return result;
  };
}

test('returns cached non-undefined values without calling fetcher or cache.put', async () => {
  const key = 'key';
  const log = [];
  const cachedValue = { a: 1 };

  const cache = {
    get: recordingMock('get', log, cachedValue),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, undefined);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, cachedValue);
  assert.deepEqual(log, [['get', key]]);
});

test('returns cached null without calling fetcher or cache.put', async () => {
  const key = 'key';
  const log = [];

  const cache = {
    get: recordingMock('get', log, null),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, undefined);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [['get', key]]);
});

test('returns cached 0 without calling fetcher or cache.put', async () => {
  const key = 'key';
  const log = [];

  const cache = {
    get: recordingMock('get', log, 0),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, undefined);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [['get', key]]);
});

test('returns cached false without calling fetcher or cache.put', async () => {
  const key = 'key';
  const log = [];

  const cache = {
    get: recordingMock('get', log, false),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, undefined);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, false);
  assert.deepEqual(log, [['get', key]]);
});

test('returns cached empty string without calling fetcher or cache.put', async () => {
  const key = 'key';
  const log = [];

  const cache = {
    get: recordingMock('get', log, ''),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, undefined);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, '');
  assert.deepEqual(log, [['get', key]]);
});

test('fetches and stores undefined cache result with normal value', async () => {
  const key = 'key';
  const log = [];
  const fetchedValue = 'fetched';

  const cache = {
    get: recordingMock('get', log, undefined),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, fetchedValue);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, fetchedValue);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, fetchedValue],
  ]);
});

test('fetches and stores undefined cache result with null fetched value', async () => {
  const key = 'key';
  const log = [];

  const cache = {
    get: recordingMock('get', log, undefined),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, null);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, null],
  ]);
});

test('fetches and stores undefined cache result with 0 fetched value', async () => {
  const key = 'key';
  const log = [];

  const cache = {
    get: recordingMock('get', log, undefined),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, 0);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 0],
  ]);
});

test('fetches and stores undefined cache result with object fetched value', async () => {
  const key = 'key';
  const log = [];
  const fetchedValue = { a: 1 };

  const cache = {
    get: recordingMock('get', log, undefined),
    put: recordingMock('put', log, undefined),
  };
  const fetcher = recordingMock('fetcher', log, fetchedValue);

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, fetchedValue);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, fetchedValue],
  ]);
});

test('awaits cache.get before calling fetcher', async () => {
  const key = 'key';
  const log = [];
  const getGate = gate();

  const cache = {
    get: (...args) => {
      log.push(['get', ...args]);
      return getGate.promise;
    },
    put: (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };
  const fetcher = (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const operation = loadOrFetch(key, cache, fetcher);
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
  assert.deepEqual(log, [['get', key]]);

  getGate.resolve(undefined);
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);
});

test('awaits fetcher before calling cache.put', async () => {
  const key = 'key';
  const log = [];
  const fetcherGate = gate();

  const cache = {
    get: (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };
  const fetcher = (...args) => {
    log.push(['fetcher', ...args]);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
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
    ['get', key],
    ['fetcher', key],
  ]);

  fetcherGate.resolve('fetched');
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);
});

test('awaits cache.put before settling', async () => {
  const key = 'key';
  const log = [];
  const putGate = gate();

  const cache = {
    get: (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: (...args) => {
      log.push(['put', ...args]);
      return putGate.promise;
    },
  };
  const fetcher = (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const operation = loadOrFetch(key, cache, fetcher);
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
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);

  putGate.resolve(undefined);
  assert.equal(await operation, 'fetched');
});

test('propagates the same cache.get error instance and does not call fetcher or cache.put', async () => {
  const key = 'key';
  const log = [];
  const expectedError = new Error('get failed');
  const getGate = gate();

  const cache = {
    get: (...args) => {
      log.push(['get', ...args]);
      return getGate.promise;
    },
    put: (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };
  const fetcher = (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  getGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [['get', key]]);
});

test('propagates the same fetcher error instance and does not call cache.put', async () => {
  const key = 'key';
  const log = [];
  const expectedError = new Error('fetcher failed');
  const fetcherGate = gate();

  const cache = {
    get: (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };
  const fetcher = (...args) => {
    log.push(['fetcher', ...args]);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
  ]);

  fetcherGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
  ]);
});

test('propagates the same cache.put error instance', async () => {
  const key = 'key';
  const log = [];
  const expectedError = new Error('put failed');
  const putGate = gate();

  const cache = {
    get: (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: (...args) => {
      log.push(['put', ...args]);
      return putGate.promise;
    },
  };
  const fetcher = (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);

  putGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);
});
