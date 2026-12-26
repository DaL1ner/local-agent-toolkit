import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

function createGate() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });

  let released = false;
  const release = (value) => {
    if (!released) {
      released = true;
      resolve(value);
    }
  };

  return { promise, release };
}

function observeSettlement(promise) {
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

test('returns cached non-undefined value without calling fetcher or put', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return Promise.resolve();
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return Promise.resolve();
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = observeSettlement(promise);

  await setImmediate();
  assert.deepEqual(callLog, [['get', [key]]]);
  assert.equal(isSettled(), false);

  getGate.release('cached');
  const result = await promise;

  assert.equal(result, 'cached');
  assert.deepEqual(callLog, [['get', [key]]]);
});

test('returns cached null without calling fetcher or put', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return Promise.resolve();
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return Promise.resolve();
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = observeSettlement(promise);

  await setImmediate();
  assert.deepEqual(callLog, [['get', [key]]]);
  assert.equal(isSettled(), false);

  getGate.release(null);
  const result = await promise;

  assert.equal(result, null);
  assert.deepEqual(callLog, [['get', [key]]]);
});

test('returns cached 0 without calling fetcher or put', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return Promise.resolve();
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return Promise.resolve();
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = observeSettlement(promise);

  await setImmediate();
  assert.deepEqual(callLog, [['get', [key]]]);
  assert.equal(isSettled(), false);

  getGate.release(0);
  const result = await promise;

  assert.equal(result, 0);
  assert.deepEqual(callLog, [['get', [key]]]);
});

test('fetches and stores undefined cache value with awaited stages', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();
  const fetcherGate = createGate();
  const putGate = createGate();

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return putGate.promise;
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return fetcherGate.promise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = observeSettlement(promise);

  await setImmediate();
  assert.deepEqual(callLog, [['get', [key]]]);
  assert.equal(isSettled(), false);

  getGate.release(undefined);
  await setImmediate();
  assert.deepEqual(callLog, [['get', [key]], ['fetcher', [key]]]);
  assert.equal(isSettled(), false);

  fetcherGate.release('fetched');
  await setImmediate();
  assert.deepEqual(callLog, [
    ['get', [key]],
    ['fetcher', [key]],
    ['put', [key, 'fetched']]
  ]);
  assert.equal(isSettled(), false);

  putGate.release();
  const result = await promise;

  assert.equal(result, 'fetched');
  assert.deepEqual(callLog, [
    ['get', [key]],
    ['fetcher', [key]],
    ['put', [key, 'fetched']]
  ]);
});

test('fetches and stores null fetched value', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();
  const fetcherGate = createGate();
  const putGate = createGate();

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return putGate.promise;
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return fetcherGate.promise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = observeSettlement(promise);

  await setImmediate();
  getGate.release(undefined);
  await setImmediate();
  fetcherGate.release(null);
  await setImmediate();
  putGate.release();

  const result = await promise;

  assert.equal(result, null);
  assert.deepEqual(callLog, [
    ['get', [key]],
    ['fetcher', [key]],
    ['put', [key, null]]
  ]);
  assert.equal(isSettled(), true);
});

test('fetches and stores 0 fetched value', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();
  const fetcherGate = createGate();
  const putGate = createGate();

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return putGate.promise;
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return fetcherGate.promise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  const isSettled = observeSettlement(promise);

  await setImmediate();
  getGate.release(undefined);
  await setImmediate();
  fetcherGate.release(0);
  await setImmediate();
  putGate.release();

  const result = await promise;

  assert.equal(result, 0);
  assert.deepEqual(callLog, [
    ['get', [key]],
    ['fetcher', [key]],
    ['put', [key, 0]]
  ]);
  assert.equal(isSettled(), true);
});

test('propagates cache.get rejection and does not call fetcher or put', async () => {
  const key = 'key';
  const callLog = [];
  const error = new Error('get failed');

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return Promise.reject(error);
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return Promise.resolve();
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return Promise.resolve();
  };

  const promise = loadOrFetch(key, cache, fetcher);
  await assert.rejects(() => promise, (actual) => actual === error);

  assert.deepEqual(callLog, [['get', [key]]]);
});

test('propagates fetcher rejection and does not call put', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();
  const error = new Error('fetcher failed');

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return Promise.resolve();
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return Promise.reject(error);
  };

  const promise = loadOrFetch(key, cache, fetcher);
  await setImmediate();
  getGate.release(undefined);
  await setImmediate();

  await assert.rejects(() => promise, (actual) => actual === error);

  assert.deepEqual(callLog, [
    ['get', [key]],
    ['fetcher', [key]]
  ]);
});

test('propagates cache.put rejection', async () => {
  const key = 'key';
  const callLog = [];
  const getGate = createGate();
  const fetcherGate = createGate();
  const error = new Error('put failed');

  const cache = {
    get: (...args) => {
      callLog.push(['get', args]);
      return getGate.promise;
    },
    put: (...args) => {
      callLog.push(['put', args]);
      return Promise.reject(error);
    }
  };

  const fetcher = (...args) => {
    callLog.push(['fetcher', args]);
    return fetcherGate.promise;
  };

  const promise = loadOrFetch(key, cache, fetcher);
  await setImmediate();
  getGate.release(undefined);
  await setImmediate();
  fetcherGate.release('fetched');
  await setImmediate();

  await assert.rejects(() => promise, (actual) => actual === error);

  assert.deepEqual(callLog, [
    ['get', [key]],
    ['fetcher', [key]],
    ['put', [key, 'fetched']]
  ]);
});
