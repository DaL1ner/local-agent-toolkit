import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

function createPromise() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function trackSettlement(promise) {
  let settled = false;
  promise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );
  return () => settled;
}

test('returns cached value when cache.get resolves to null', async () => {
  const key = 'key-null';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return Promise.reject(new Error('put should not be called'));
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return Promise.reject(new Error('fetcher should not be called'));
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);

  resolveGet(null);
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);
  assert.equal(await promise, null);
});

test('returns cached value when cache.get resolves to 0', async () => {
  const key = 'key-zero';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return Promise.reject(new Error('put should not be called'));
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return Promise.reject(new Error('fetcher should not be called'));
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);

  resolveGet(0);
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);
  assert.equal(await promise, 0);
});

test('returns cached value when cache.get resolves to a non-undefined value', async () => {
  const key = 'key-value';
  const cachedValue = 'cached';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return Promise.reject(new Error('put should not be called'));
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return Promise.reject(new Error('fetcher should not be called'));
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);

  resolveGet(cachedValue);
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);
  assert.equal(await promise, cachedValue);
});

test('fetches and stores value when cache.get resolves to undefined', async () => {
  const key = 'key-undefined';
  const fetchedValue = 'fetched';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const { promise: fetcherPromise, resolve: resolveFetcher } = createPromise();
  const { promise: putPromise, resolve: resolvePut } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return putPromise;
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return fetcherPromise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);

  resolveGet(undefined);
  await setImmediate();

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] }
  ]);

  resolveFetcher(fetchedValue);
  await setImmediate();

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] },
    { name: 'put', args: [key, fetchedValue] }
  ]);

  resolvePut();
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] },
    { name: 'put', args: [key, fetchedValue] }
  ]);
  assert.equal(await promise, fetchedValue);
});

test('fetches and stores null when fetcher resolves to null', async () => {
  const key = 'key-null-fetched';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const { promise: fetcherPromise, resolve: resolveFetcher } = createPromise();
  const { promise: putPromise, resolve: resolvePut } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return putPromise;
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return fetcherPromise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  resolveGet(undefined);
  await setImmediate();

  resolveFetcher(null);
  await setImmediate();

  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] },
    { name: 'put', args: [key, null] }
  ]);

  resolvePut();
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.equal(await promise, null);
});

test('fetches and stores 0 when fetcher resolves to 0', async () => {
  const key = 'key-zero-fetched';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const { promise: fetcherPromise, resolve: resolveFetcher } = createPromise();
  const { promise: putPromise, resolve: resolvePut } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return putPromise;
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return fetcherPromise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  resolveGet(undefined);
  await setImmediate();

  resolveFetcher(0);
  await setImmediate();

  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] },
    { name: 'put', args: [key, 0] }
  ]);

  resolvePut();
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.equal(await promise, 0);
});

test('propagates cache.get rejection and does not call fetcher or put', async () => {
  const key = 'key-get-reject';
  const expectedError = new Error('get failed');
  const { promise: getPromise, reject: rejectGet } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return Promise.reject(new Error('put should not be called'));
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return Promise.reject(new Error('fetcher should not be called'));
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  assert.equal(isSettled(), false);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);

  rejectGet(expectedError);
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [{ name: 'get', args: [key] }]);
  await assert.rejects(() => promise, (actual) => actual === expectedError);
});

test('propagates fetcher rejection and does not call put', async () => {
  const key = 'key-fetcher-reject';
  const expectedError = new Error('fetcher failed');
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const { promise: fetcherPromise, reject: rejectFetcher } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return Promise.reject(new Error('put should not be called'));
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return fetcherPromise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  resolveGet(undefined);
  await setImmediate();

  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] }
  ]);

  rejectFetcher(expectedError);
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] }
  ]);
  await assert.rejects(() => promise, (actual) => actual === expectedError);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const key = 'key-put-reject';
  const expectedError = new Error('put failed');
  const fetchedValue = 'fetched';
  const { promise: getPromise, resolve: resolveGet } = createPromise();
  const { promise: fetcherPromise, resolve: resolveFetcher } = createPromise();
  const { promise: putPromise, reject: rejectPut } = createPromise();
  const calls = [];

  const cache = {
    get: (...args) => {
      calls.push({ name: 'get', args });
      return getPromise;
    },
    put: (...args) => {
      calls.push({ name: 'put', args });
      return putPromise;
    }
  };

  const fetcher = (...args) => {
    calls.push({ name: 'fetcher', args });
    return fetcherPromise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = trackSettlement(promise);

  resolveGet(undefined);
  await setImmediate();

  resolveFetcher(fetchedValue);
  await setImmediate();

  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] },
    { name: 'put', args: [key, fetchedValue] }
  ]);

  rejectPut(expectedError);
  await setImmediate();

  assert.equal(isSettled(), true);
  assert.deepEqual(calls, [
    { name: 'get', args: [key] },
    { name: 'fetcher', args: [key] },
    { name: 'put', args: [key, fetchedValue] }
  ]);
  await assert.rejects(() => promise, (actual) => actual === expectedError);
});
