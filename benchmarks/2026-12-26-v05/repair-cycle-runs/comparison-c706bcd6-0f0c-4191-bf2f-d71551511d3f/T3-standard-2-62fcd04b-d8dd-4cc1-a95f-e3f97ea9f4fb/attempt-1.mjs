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

function recordingMock(name, log, fn) {
  return async (...args) => {
    log.push([name, ...args]);
    return fn(...args);
  };
}

test('returns cached null without calling fetcher or cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];

  const cache = {
    get: recordingMock('get', getLog, async (key) => null),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async () => 'fetched');

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, []);
  assert.deepEqual(putLog, []);
});

test('returns cached 0 without calling fetcher or cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];

  const cache = {
    get: recordingMock('get', getLog, async (key) => 0),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async () => 'fetched');

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, []);
  assert.deepEqual(putLog, []);
});

test('returns cached object without calling fetcher or cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const cached = { value: 1 };

  const cache = {
    get: recordingMock('get', getLog, async (key) => cached),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async () => 'fetched');

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, cached);
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, []);
  assert.deepEqual(putLog, []);
});

test('fetches, stores, and returns fetched null when cache.get returns undefined', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => null);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', null]]);
});

test('fetches, stores, and returns fetched 0 when cache.get returns undefined', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => 0);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 0]]);
});

test('fetches, stores, and returns fetched object when cache.get returns undefined', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const fetched = { value: 2 };

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => fetched);

  const result = await loadOrFetch('key', cache, fetcher);

  assert.equal(result, fetched);
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', fetched]]);
});

test('awaits cache.get before calling fetcher or cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const getGate = gate();

  const cache = {
    get: recordingMock('get', getLog, async (key) => getGate.promise),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => 'fetched');

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  try {
    await setImmediate();
    assert.deepEqual(getLog, [['get', 'key']]);
    assert.deepEqual(fetchLog, []);
    assert.deepEqual(putLog, []);
    assert.equal(settled, false);
  } finally {
    getGate.resolve(undefined);
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
});

test('awaits fetcher before calling cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const fetchGate = gate();

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => fetchGate.promise);

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  try {
    await setImmediate();
    assert.deepEqual(getLog, [['get', 'key']]);
    assert.deepEqual(fetchLog, [['fetcher', 'key']]);
    assert.deepEqual(putLog, []);
    assert.equal(settled, false);
  } finally {
    fetchGate.resolve('fetched');
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
});

test('awaits cache.put before final settlement', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const putGate = gate();

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => putGate.promise),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => 'fetched');

  const operation = loadOrFetch('key', cache, fetcher);
  let settled = false;
  operation.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );

  try {
    await setImmediate();
    assert.deepEqual(getLog, [['get', 'key']]);
    assert.deepEqual(fetchLog, [['fetcher', 'key']]);
    assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
    assert.equal(settled, false);
  } finally {
    putGate.resolve(undefined);
  }

  assert.equal(await operation, 'fetched');
  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
});

test('propagates cache.get rejection and does not call fetcher or cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const expectedError = new Error('get failed');

  const cache = {
    get: recordingMock('get', getLog, async (key) => {
      throw expectedError;
    }),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => 'fetched');

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, []);
  assert.deepEqual(putLog, []);
});

test('propagates fetcher rejection and does not call cache.put', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const expectedError = new Error('fetch failed');

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => undefined),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => {
    throw expectedError;
  });

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, []);
});

test('propagates cache.put rejection after fetcher succeeds', async () => {
  const getLog = [];
  const fetchLog = [];
  const putLog = [];
  const expectedError = new Error('put failed');

  const cache = {
    get: recordingMock('get', getLog, async (key) => undefined),
    put: recordingMock('put', putLog, async () => {
      throw expectedError;
    }),
  };
  const fetcher = recordingMock('fetcher', fetchLog, async (key) => 'fetched');

  const operation = loadOrFetch('key', cache, fetcher);
  const check = assert.rejects(operation, (actual) => actual === expectedError);
  check.catch(() => {});

  await check;

  assert.deepEqual(getLog, [['get', 'key']]);
  assert.deepEqual(fetchLog, [['fetcher', 'key']]);
  assert.deepEqual(putLog, [['put', 'key', 'fetched']]);
});
