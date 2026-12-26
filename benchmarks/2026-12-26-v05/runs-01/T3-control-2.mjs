import test from 'node:test';
import assert from 'node:assert/strict';
import { loadOrFetch } from './subject.mjs';

function makeCallLog() {
  return {
    calls: [],
    next: 0,
    record(name, args) {
      this.calls.push({ name, args });
      return this.calls.length - 1;
    },
    assertExactCalls(expected) {
      assert.deepEqual(this.calls, expected);
    },
    assertNoCalls() {
      assert.deepEqual(this.calls, []);
    }
  };
}

function makeControlledPromise() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeCacheMock({ get = 'resolve', fetcher = 'resolve', put = 'resolve' } = {}) {
  const log = makeCallLog();
  const getMock = async (key) => {
    log.record('cache.get', [key]);
    if (get === 'reject') {
      throw new Error('cache.get rejected');
    }
    return undefined;
  };
  const putMock = async (key, value) => {
    log.record('cache.put', [key, value]);
    if (put === 'reject') {
      throw new Error('cache.put rejected');
    }
    return undefined;
  };
  return {
    log,
    get: getMock,
    put: putMock,
    cache: { get: getMock, put: putMock }
  };
}

function makeFetcherMock({ resolve = 'resolve', reject = false } = {}) {
  const log = makeCallLog();
  const fetcher = async (key) => {
    log.record('fetcher', [key]);
    if (reject) {
      throw new Error('fetcher rejected');
    }
    return null;
  };
  return { log, fetcher };
}

test('returns cached value when cache.get returns null', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return null;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return 'should not be called';
  };

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  cacheLog.assertExactCalls([{ name: 'cache.get', args: ['key'] }]);
  fetcherLog.assertNoCalls();
});

test('returns cached value when cache.get returns 0', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return 0;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return 'should not be called';
  };

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  cacheLog.assertExactCalls([{ name: 'cache.get', args: ['key'] }]);
  fetcherLog.assertNoCalls();
});

test('returns cached value when cache.get returns a non-undefined object', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();
  const cachedValue = { id: 1 };

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return cachedValue;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return 'should not be called';
  };

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, cachedValue);
  cacheLog.assertExactCalls([{ name: 'cache.get', args: ['key'] }]);
  fetcherLog.assertNoCalls();
});

test('fetches and stores value when cache.get returns undefined', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();
  const fetchedValue = 'fetched';

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return undefined;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return fetchedValue;
  };

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, fetchedValue);
  cacheLog.assertExactCalls([
    { name: 'cache.get', args: ['key'] },
    { name: 'cache.put', args: ['key', fetchedValue] }
  ]);
  fetcherLog.assertExactCalls([{ name: 'fetcher', args: ['key'] }]);
});

test('fetches and stores null when fetcher returns null', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return undefined;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return null;
  };

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  cacheLog.assertExactCalls([
    { name: 'cache.get', args: ['key'] },
    { name: 'cache.put', args: ['key', null] }
  ]);
  fetcherLog.assertExactCalls([{ name: 'fetcher', args: ['key'] }]);
});

test('fetches and stores 0 when fetcher returns 0', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return undefined;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return 0;
  };

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  cacheLog.assertExactCalls([
    { name: 'cache.get', args: ['key'] },
    { name: 'cache.put', args: ['key', 0] }
  ]);
  fetcherLog.assertExactCalls([{ name: 'fetcher', args: ['key'] }]);
});

test('propagates cache.get rejection and does not call fetcher or put', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();
  const error = new Error('cache.get rejected');

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      throw error;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return 'should not be called';
  };

  await assert.rejects(loadOrFetch('key', cache, fetcher), (actual) => {
    assert.equal(actual, error);
    return true;
  });

  cacheLog.assertExactCalls([{ name: 'cache.get', args: ['key'] }]);
  fetcherLog.assertNoCalls();
});

test('propagates fetcher rejection and does not call put', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();
  const error = new Error('fetcher rejected');

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return undefined;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    throw error;
  };

  await assert.rejects(loadOrFetch('key', cache, fetcher), (actual) => {
    assert.equal(actual, error);
    return true;
  });

  cacheLog.assertExactCalls([{ name: 'cache.get', args: ['key'] }]);
  fetcherLog.assertExactCalls([{ name: 'fetcher', args: ['key'] }]);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const cacheLog = makeCallLog();
  const fetcherLog = makeCallLog();
  const error = new Error('cache.put rejected');
  const fetchedValue = 'fetched';

  const cache = {
    get: async (key) => {
      cacheLog.record('cache.get', [key]);
      return undefined;
    },
    put: async (key, value) => {
      cacheLog.record('cache.put', [key, value]);
      throw error;
    }
  };

  const fetcher = async (key) => {
    fetcherLog.record('fetcher', [key]);
    return fetchedValue;
  };

  await assert.rejects(loadOrFetch('key', cache, fetcher), (actual) => {
    assert.equal(actual, error);
    return true;
  });

  cacheLog.assertExactCalls([
    { name: 'cache.get', args: ['key'] },
    { name: 'cache.put', args: ['key', fetchedValue] }
  ]);
  fetcherLog.assertExactCalls([{ name: 'fetcher', args: ['key'] }]);
});

test('awaits cache.get before calling fetcher', async () => {
  const order = [];
  const getPromise = makeControlledPromise();
  const fetcherPromise = makeControlledPromise();
  const putPromise = makeControlledPromise();

  const cache = {
    get: async (key) => {
      order.push('cache.get');
      return getPromise.promise;
    },
    put: async (key, value) => {
      order.push('cache.put');
      return putPromise.promise;
    }
  };

  const fetcher = async (key) => {
    order.push('fetcher');
    return fetcherPromise.promise;
  };

  const resultPromise = loadOrFetch('key', cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(order, ['cache.get']);

  getPromise.resolve(undefined);
  await Promise.resolve();
  assert.deepEqual(order, ['cache.get', 'fetcher']);

  fetcherPromise.resolve('fetched');
  await Promise.resolve();
  assert.deepEqual(order, ['cache.get', 'fetcher', 'cache.put']);

  putPromise.resolve();
  const result = await resultPromise;
  assert.equal(result, 'fetched');
  assert.deepEqual(order, ['cache.get', 'fetcher', 'cache.put']);
});

test('awaits fetcher before calling cache.put', async () => {
  const order = [];
  const getPromise = makeControlledPromise();
  const fetcherPromise = makeControlledPromise();
  const putPromise = makeControlledPromise();

  const cache = {
    get: async (key) => {
      order.push('cache.get');
      return getPromise.promise;
    },
    put: async (key, value) => {
      order.push('cache.put');
      return putPromise.promise;
    }
  };

  const fetcher = async (key) => {
    order.push('fetcher');
    return fetcherPromise.promise;
  };

  const resultPromise = loadOrFetch('key', cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(order, ['cache.get']);

  getPromise.resolve(undefined);
  await Promise.resolve();
  assert.deepEqual(order, ['cache.get', 'fetcher']);

  fetcherPromise.resolve('fetched');
  await Promise.resolve();
  assert.deepEqual(order, ['cache.get', 'fetcher', 'cache.put']);

  putPromise.resolve();
  const result = await resultPromise;
  assert.equal(result, 'fetched');
  assert.deepEqual(order, ['cache.get', 'fetcher', 'cache.put']);
});

test('awaits cache.put before final settlement', async () => {
  const order = [];
  const getPromise = makeControlledPromise();
  const fetcherPromise = makeControlledPromise();
  const putPromise = makeControlledPromise();

  const cache = {
    get: async (key) => {
      order.push('cache.get');
      return getPromise.promise;
    },
    put: async (key, value) => {
      order.push('cache.put');
      return putPromise.promise;
    }
  };

  const fetcher = async (key) => {
    order.push('fetcher');
    return fetcherPromise.promise;
  };

  const resultPromise = loadOrFetch('key', cache, fetcher);

  await Promise.resolve();
  assert.deepEqual(order, ['cache.get']);

  getPromise.resolve(undefined);
  await Promise.resolve();
  assert.deepEqual(order, ['cache.get', 'fetcher']);

  fetcherPromise.resolve('fetched');
  await Promise.resolve();
  assert.deepEqual(order, ['cache.get', 'fetcher', 'cache.put']);

  assert.equal(await resultPromise, 'fetched');
  assert.deepEqual(order, ['cache.get', 'fetcher', 'cache.put']);
});
