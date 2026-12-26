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

function recordingMock(name, behavior, log) {
  return async (...args) => {
    log.push([name, ...args]);
    return behavior(args);
  };
}

test('returns cached non-undefined value and does not call fetcher or put', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', () => 'cached', log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 'cached');
  assert.deepEqual(log, [['get', 'key']]);
});

test('returns cached null value and does not call fetcher or put', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', () => null, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [['get', 'key']]);
});

test('returns cached zero value and does not call fetcher or put', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', () => 0, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [['get', 'key']]);
});

test('fetches and stores undefined cache miss value', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', () => undefined, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});

test('fetches and stores null fetched value', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', () => undefined, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => null, log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', null],
  ]);
});

test('fetches and stores zero fetched value', async () => {
  const log = [];
  const cache = {
    get: recordingMock('get', () => undefined, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 0, log);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 0],
  ]);
});

test('propagates cache.get rejection and does not call fetcher or put', async () => {
  const log = [];
  const expectedError = new Error('get failed');
  const cache = {
    get: recordingMock('get', () => {
      throw expectedError;
    }, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

  await assert.rejects(
    () => loadOrFetch('key', cache, fetcher),
    (actual) => actual === expectedError
  );

  assert.deepEqual(log, [['get', 'key']]);
});

test('propagates fetcher rejection and does not call put', async () => {
  const log = [];
  const expectedError = new Error('fetcher failed');
  const cache = {
    get: recordingMock('get', () => undefined, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => {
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

test('propagates cache.put rejection', async () => {
  const log = [];
  const expectedError = new Error('put failed');
  const cache = {
    get: recordingMock('get', () => undefined, log),
    put: recordingMock('put', () => {
      throw expectedError;
    }, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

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

test('awaits cache.get before calling fetcher or settling', async () => {
  const log = [];
  const getGate = gate();
  const cache = {
    get: recordingMock('get', () => getGate.promise, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => 'fetched', log);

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

  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [['get', 'key']]);
  assert.equal(settled, false);

  getGate.resolve('cached');
  assert.equal(await operation, 'cached');
  assert.deepEqual(log, [['get', 'key']]);
});

test('awaits fetcher before calling cache.put', async () => {
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const cache = {
    get: recordingMock('get', () => getGate.promise, log),
    put: recordingMock('put', () => undefined, log),
  };
  const fetcher = recordingMock('fetcher', () => fetcherGate.promise, log);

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

  await new Promise((resolve) => setImmediate(resolve));
  getGate.resolve(undefined);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
  ]);
  assert.equal(settled, false);

  fetcherGate.resolve('fetched');
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
  assert.equal(settled, false);

  assert.equal(await operation, 'fetched');
});

test('awaits cache.put before settling', async () => {
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();
  const cache = {
    get: recordingMock('get', () => getGate.promise, log),
    put: recordingMock('put', () => putGate.promise, log),
  };
  const fetcher = recordingMock('fetcher', () => fetcherGate.promise, log);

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

  await new Promise((resolve) => setImmediate(resolve));
  getGate.resolve(undefined);
  await new Promise((resolve) => setImmediate(resolve));
  fetcherGate.resolve('fetched');
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
  assert.equal(settled, false);

  putGate.resolve(undefined);
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', 'key'],
    ['fetcher', 'key'],
    ['put', 'key', 'fetched'],
  ]);
});
