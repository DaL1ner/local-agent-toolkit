import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';

test('returns cached value when cache.get returns null', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return null;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'should-not-fetch';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, []);
  assert.deepEqual(putArgs, []);
});

test('returns cached value when cache.get returns 0', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return 0;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'should-not-fetch';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, []);
  assert.deepEqual(putArgs, []);
});

test('returns cached value when cache.get returns an object', async () => {
  const key = 'k';
  const cached = { a: 1 };
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return cached;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'should-not-fetch';
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, cached);
  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, []);
  assert.deepEqual(putArgs, []);
});

test('fetches and stores when cache.get returns undefined', async () => {
  const key = 'k';
  const fetched = 'fetched';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return fetched;
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, fetched);
  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, [[key, fetched]]);
});

test('fetches and stores when fetched value is null', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return null;
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, null);
  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, [[key, null]]);
});

test('fetches and stores when fetched value is 0', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 0;
  };

  const result = await loadOrFetch(key, cache, fetcher);

  assert.equal(result, 0);
  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, [[key, 0]]);
});

test('awaits cache.get before calling fetcher', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  let resolveGet;
  const getPromise = new Promise((resolve) => {
    resolveGet = resolve;
  });

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return getPromise;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'fetched';
  };

  const resultPromise = loadOrFetch(key, cache, fetcher);

  await setImmediate();

  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, []);
  assert.deepEqual(putArgs, []);

  resolveGet(undefined);
  const result = await resultPromise;

  assert.equal(result, 'fetched');
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, [[key, 'fetched']]);
});

test('awaits fetcher before calling cache.put', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  let resolveFetcher;
  const fetcherPromise = new Promise((resolve) => {
    resolveFetcher = resolve;
  });

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return fetcherPromise;
  };

  const resultPromise = loadOrFetch(key, cache, fetcher);

  await setImmediate();

  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, []);

  resolveFetcher('fetched');
  const result = await resultPromise;

  assert.equal(result, 'fetched');
  assert.deepEqual(putArgs, [[key, 'fetched']]);
});

test('awaits cache.put before settling', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];

  let resolvePut;
  const putPromise = new Promise((resolve) => {
    resolvePut = resolve;
  });

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return putPromise;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'fetched';
  };

  const resultPromise = loadOrFetch(key, cache, fetcher);

  await setImmediate();

  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, [[key, 'fetched']]);

  resolvePut(undefined);
  const result = await resultPromise;

  assert.equal(result, 'fetched');
});

test('propagates cache.get rejection and does not call fetcher or put', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];
  const expectedError = new Error('get failed');

  let rejectGet;
  const getPromise = new Promise((_, reject) => {
    rejectGet = reject;
  });

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return getPromise;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'fetched';
  };

  const resultPromise = loadOrFetch(key, cache, fetcher);

  await setImmediate();

  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, []);
  assert.deepEqual(putArgs, []);

  rejectGet(expectedError);

  await assert.rejects(resultPromise, (actual) => actual === expectedError);

  assert.deepEqual(fetcherArgs, []);
  assert.deepEqual(putArgs, []);
});

test('propagates fetcher rejection and does not call put', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];
  const expectedError = new Error('fetch failed');

  let rejectFetcher;
  const fetcherPromise = new Promise((_, reject) => {
    rejectFetcher = reject;
  });

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return undefined;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return fetcherPromise;
  };

  const resultPromise = loadOrFetch(key, cache, fetcher);

  await setImmediate();

  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, []);

  rejectFetcher(expectedError);

  await assert.rejects(resultPromise, (actual) => actual === expectedError);

  assert.deepEqual(putArgs, []);
});

test('propagates cache.put rejection', async () => {
  const key = 'k';
  const getArgs = [];
  const fetcherArgs = [];
  const putArgs = [];
  const expectedError = new Error('put failed');

  let rejectPut;
  const putPromise = new Promise((_, reject) => {
    rejectPut = reject;
  });

  const cache = {
    get: (...args) => {
      getArgs.push(args);
      return undefined;
    },
    put: (...args) => {
      putArgs.push(args);
      return putPromise;
    },
  };

  const fetcher = (...args) => {
    fetcherArgs.push(args);
    return 'fetched';
  };

  const resultPromise = loadOrFetch(key, cache, fetcher);

  await setImmediate();

  assert.deepEqual(getArgs, [[key]]);
  assert.deepEqual(fetcherArgs, [[key]]);
  assert.deepEqual(putArgs, [[key, 'fetched']]);

  rejectPut(expectedError);

  await assert.rejects(resultPromise, (actual) => actual === expectedError);
});
