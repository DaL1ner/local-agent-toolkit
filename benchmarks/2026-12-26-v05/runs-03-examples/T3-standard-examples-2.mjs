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

test('returns cached value after awaiting cache.get and never calls fetcher or cache.put', async () => {
  const log = [];
  const getGate = gate();
  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => {
      throw new Error('cache.put should not be called');
    }, log),
  };
  const fetcher = recordingMock('fetcher', async () => {
    throw new Error('fetcher should not be called');
  }, log);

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

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['cache.get', 'key']]);

  getGate.resolve('cached');
  assert.equal(await operation, 'cached');
  assert.deepEqual(log, [['cache.get', 'key']]);
});

test('returns cached null after awaiting cache.get and never calls fetcher or cache.put', async () => {
  const log = [];
  const getGate = gate();
  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => {
      throw new Error('cache.put should not be called');
    }, log),
  };
  const fetcher = recordingMock('fetcher', async () => {
    throw new Error('fetcher should not be called');
  }, log);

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

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['cache.get', 'key']]);

  getGate.resolve(null);
  assert.equal(await operation, null);
  assert.deepEqual(log, [['cache.get', 'key']]);
});

test('returns cached 0 after awaiting cache.get and never calls fetcher or cache.put', async () => {
  const log = [];
  const getGate = gate();
  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => {
      throw new Error('cache.put should not be called');
    }, log),
  };
  const fetcher = recordingMock('fetcher', async () => {
    throw new Error('fetcher should not be called');
  }, log);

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

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['cache.get', 'key']]);

  getGate.resolve(0);
  assert.equal(await operation, 0);
  assert.deepEqual(log, [['cache.get', 'key']]);
});

test('fetches, awaits fetcher, then awaits cache.put before settling when cache.get returns undefined', async () => {
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => putGate.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => fetcherGate.promise, log);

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

  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [['cache.get', 'key']]);

  getGate.resolve(undefined);
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
  ]);

  fetcherGate.resolve('fetched');
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);

  putGate.resolve(undefined);
  assert.equal(await operation, 'fetched');
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
});

test('returns fetched null unchanged after awaiting cache.put', async () => {
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => putGate.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => fetcherGate.promise, log);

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

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetcherGate.resolve(null);
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', null],
  ]);

  putGate.resolve(undefined);
  assert.equal(await operation, null);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', null],
  ]);
});

test('returns fetched 0 unchanged after awaiting cache.put', async () => {
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const putGate = gate();

  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => putGate.promise, log),
  };
  const fetcher = recordingMock('fetcher', async () => fetcherGate.promise, log);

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

  await setImmediate();
  getGate.resolve(undefined);
  await setImmediate();
  fetcherGate.resolve(0);
  await setImmediate();
  assert.equal(settled, false);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 0],
  ]);

  putGate.resolve(undefined);
  assert.equal(await operation, 0);
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 0],
  ]);
});

test('propagates the same cache.get error instance and does not call fetcher or cache.put', async () => {
  const log = [];
  const expectedError = new Error('get failed');
  const cache = {
    get: recordingMock('cache.get', async () => {
      throw expectedError;
    }, log),
    put: recordingMock('cache.put', async () => {
      throw new Error('cache.put should not be called');
    }, log),
  };
  const fetcher = recordingMock('fetcher', async () => {
    throw new Error('fetcher should not be called');
  }, log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;
  assert.deepEqual(log, [['cache.get', 'key']]);
});

test('propagates the same fetcher error instance and does not call cache.put', async () => {
  const log = [];
  const getGate = gate();
  const expectedError = new Error('fetch failed');
  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => {
      throw new Error('cache.put should not be called');
    }, log),
  };
  const fetcher = recordingMock('fetcher', async () => {
    throw expectedError;
  }, log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  getGate.resolve(undefined);
  await check;
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
  ]);
});

test('propagates the same cache.put error instance after fetcher succeeds', async () => {
  const log = [];
  const getGate = gate();
  const fetcherGate = gate();
  const expectedError = new Error('put failed');
  const cache = {
    get: recordingMock('cache.get', async () => getGate.promise, log),
    put: recordingMock('cache.put', async () => {
      throw expectedError;
    }, log),
  };
  const fetcher = recordingMock('fetcher', async () => fetcherGate.promise, log);

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  getGate.resolve(undefined);
  fetcherGate.resolve('fetched');
  await check;
  assert.deepEqual(log, [
    ['cache.get', 'key'],
    ['fetcher', 'key'],
    ['cache.put', 'key', 'fetched'],
  ]);
});
