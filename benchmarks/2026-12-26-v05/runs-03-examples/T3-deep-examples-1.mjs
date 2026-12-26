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

function isSettled(promise) {
  let settled = false;
  promise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    }
  );
  return settled;
}

test('returns cached value when cache.get resolves to a non-undefined object', async () => {
  const key = 'key';
  const cachedValue = { value: 1 };
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return undefined;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return undefined;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(
    () => undefined,
    () => undefined
  );

  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(isSettled(operation), false);

  getGate.resolve(cachedValue);
  await setImmediate();

  assert.equal(await operation, cachedValue);
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('returns cached null when cache.get resolves to null', async () => {
  const key = 'key';
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return undefined;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return undefined;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(
    () => undefined,
    () => undefined
  );

  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(isSettled(operation), false);

  getGate.resolve(null);
  await setImmediate();

  assert.equal(await operation, null);
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('returns cached zero when cache.get resolves to zero', async () => {
  const key = 'key';
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return undefined;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return undefined;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(
    () => undefined,
    () => undefined
  );

  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(isSettled(operation), false);

  getGate.resolve(0);
  await setImmediate();

  assert.equal(await operation, 0);
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('awaits get, fetcher, and put before proceeding', async () => {
  const key = 'key';
  const fetchedValue = { value: 2 };
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return putGate.promise;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(
    () => undefined,
    () => undefined
  );

  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
  assert.equal(isSettled(operation), false);

  getGate.resolve(undefined);
  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, []);
  assert.equal(isSettled(operation), false);

  fetcherGate.resolve(fetchedValue);
  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, [[key, fetchedValue]]);
  assert.equal(isSettled(operation), false);

  putGate.resolve(undefined);
  await setImmediate();

  assert.equal(await operation, fetchedValue);
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, [[key, fetchedValue]]);
});

test('fetches and stores null when cache.get resolves to undefined', async () => {
  const key = 'key';
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return putGate.promise;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(
    () => undefined,
    () => undefined
  );

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetcherGate.resolve(null);
  await setImmediate();
  putGate.resolve(undefined);
  await setImmediate();

  assert.equal(await operation, null);
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, [[key, null]]);
});

test('fetches and stores zero when cache.get resolves to undefined', async () => {
  const key = 'key';
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return putGate.promise;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  operation.then(
    () => undefined,
    () => undefined
  );

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetcherGate.resolve(0);
  await setImmediate();
  putGate.resolve(undefined);
  await setImmediate();

  assert.equal(await operation, 0);
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, [[key, 0]]);
});

test('propagates cache.get rejection and does not call fetcher or put', async () => {
  const key = 'key';
  const expectedError = new Error('get failed');
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return undefined;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return undefined;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => undefined);

  await setImmediate();
  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);

  getGate.reject(expectedError);
  await check;

  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, []);
  assert.deepEqual(putLog, []);
});

test('propagates fetcher rejection and does not call put', async () => {
  const key = 'key';
  const expectedError = new Error('fetcher failed');
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();
  const fetcherGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return undefined;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => undefined);

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();

  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, []);

  fetcherGate.reject(expectedError);
  await check;

  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, []);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const key = 'key';
  const expectedError = new Error('put failed');
  const fetchedValue = { value: 3 };
  const getLog = [];
  const fetcherLog = [];
  const putLog = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: async (...args) => {
      getLog.push(args);
      return getGate.promise;
    },
    put: async (...args) => {
      putLog.push(args);
      return putGate.promise;
    }
  };

  const fetcher = async (...args) => {
    fetcherLog.push(args);
    return fetcherGate.promise;
  };

  const operation = loadOrFetch(key, cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => undefined);

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetcherGate.resolve(fetchedValue);
  await setImmediate();

  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, [[key, fetchedValue]]);

  putGate.reject(expectedError);
  await check;

  assert.deepEqual(getLog, [[key]]);
  assert.deepEqual(fetcherLog, [[key]]);
  assert.deepEqual(putLog, [[key, fetchedValue]]);
});
