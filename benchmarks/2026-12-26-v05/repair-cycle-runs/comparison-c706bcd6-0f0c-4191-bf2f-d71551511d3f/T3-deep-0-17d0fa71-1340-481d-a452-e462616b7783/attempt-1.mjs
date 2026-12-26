import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

function gate() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('returns a cached string value and does not call fetcher or cache.put', async () => {
  const key = 'k1';
  const log = [];

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return 'cached';
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'cached');
  assert.deepEqual(log, [['get', key]]);
});

test('returns a cached null value and does not call fetcher or cache.put', async () => {
  const key = 'k2';
  const log = [];

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return null;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [['get', key]]);
});

test('returns a cached zero value and does not call fetcher or cache.put', async () => {
  const key = 'k3';
  const log = [];

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return 0;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [['get', key]]);
});

test('awaits cache.get before returning a cached value', async () => {
  const key = 'k4';
  const log = [];
  const pending = gate();

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return pending.promise;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(() => {
    settled = true;
  }, () => {
    settled = true;
  });

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['get', key]]);

  pending.resolve('cached');
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, 'cached');
  assert.deepEqual(log, [['get', key]]);
});

test('fetches on cache miss and stores the fetched value', async () => {
  const key = 'k5';
  const log = [];

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 'fetched');
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);
});

test('awaits cache.get, fetcher, and cache.put in order on cache miss', async () => {
  const key = 'k6';
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return getGate.promise;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return putGate.promise;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  let settled = false;
  operation.then(() => {
    settled = true;
  }, () => {
    settled = true;
  });

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['get', key]]);

  getGate.resolve(undefined);
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
  ]);

  fetcherGate.resolve('fetched');
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);

  putGate.resolve(undefined);
  await setImmediate();

  assert.equal(settled, true);
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 'fetched'],
  ]);
});

test('stores and returns a fetched null value', async () => {
  const key = 'k7';
  const log = [];

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return null;
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, null],
  ]);
});

test('stores and returns a fetched zero value', async () => {
  const key = 'k8';
  const log = [];

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return undefined;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 0;
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(log, [
    ['get', key],
    ['fetcher', key],
    ['put', key, 0],
  ]);
});

test('propagates the same cache.get error instance and does not call fetcher or cache.put', async () => {
  const key = 'k9';
  const log = [];
  const expectedError = new Error('get failed');
  const getGate = gate();

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return getGate.promise;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return 'fetched';
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  assert.deepEqual(log, [['get', key]]);

  getGate.reject(expectedError);
  await check;

  assert.deepEqual(log, [['get', key]]);
});

test('propagates the same fetcher error instance and does not call cache.put', async () => {
  const key = 'k10';
  const log = [];
  const expectedError = new Error('fetch failed');
  const getGate = gate();
  const fetcherGate = gate();

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return getGate.promise;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return undefined;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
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
  const key = 'k11';
  const log = [];
  const expectedError = new Error('put failed');
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: async (...args) => {
      log.push(['get', ...args]);
      return getGate.promise;
    },
    put: async (...args) => {
      log.push(['put', ...args]);
      return putGate.promise;
    },
  };

  const fetcher = async (...args) => {
    log.push(['fetcher', ...args]);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetcherGate.resolve('fetched');
  await setImmediate();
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
