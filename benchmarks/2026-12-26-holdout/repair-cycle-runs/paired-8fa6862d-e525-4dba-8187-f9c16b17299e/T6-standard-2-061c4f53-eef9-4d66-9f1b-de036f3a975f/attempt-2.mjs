import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { collectResults } from './subject.mjs';

function recordingMock(name, fn, log) {
  return async (...args) => {
    log.push([name, ...args]);
    return fn(...args);
  };
}

function gate() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('empty input returns [] and makes no calls', async () => {
  const log = [];
  const fetchOne = recordingMock('fetchOne', async () => 1, log);

  const result = await collectResults([], fetchOne);

  assert.deepEqual(result, []);
  assert.deepEqual(log, []);
});

test('preserves order, original id type, and fetched values', async () => {
  const log = [];
  const objectValue = { a: 1 };

  const fetchOne = recordingMock(
    'fetchOne',
    async (id) => {
      if (id === 'null') return null;
      if (id === 'zero') return 0;
      if (id === 'object') return objectValue;
      if (id === 'string') return 'string';
      if (id === 1) return 1;

      return id;
    },
    log,
  );

  const ids = ['null', 'zero', 'object', 'string', 1];
  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(result, [
    { id: 'null', value: null },
    { id: 'zero', value: 0 },
    { id: 'object', value: objectValue },
    { id: 'string', value: 'string' },
    { id: 1, value: 1 },
  ]);

  assert.equal(result[0].id, 'null');
  assert.equal(result[1].id, 'zero');
  assert.equal(result[2].id, 'object');
  assert.equal(result[3].id, 'string');
  assert.equal(result[4].id, 1);

  assert.equal(result[0].value, null);
  assert.equal(result[1].value, 0);
  assert.equal(result[2].value, objectValue);
  assert.equal(result[3].value, 'string');
  assert.equal(result[4].value, 1);

  assert.deepEqual(log, [
    ['fetchOne', 'null'],
    ['fetchOne', 'zero'],
    ['fetchOne', 'object'],
    ['fetchOne', 'string'],
    ['fetchOne', 1],
  ]);
});

test('calls duplicate ids once per occurrence in original order', async () => {
  const log = [];
  const fetchOne = recordingMock('fetchOne', async (id) => id, log);

  const ids = [1, '1', 1, '1'];
  const result = await collectResults(ids, fetchOne);

  assert.deepEqual(result, [
    { id: 1, value: 1 },
    { id: '1', value: '1' },
    { id: 1, value: 1 },
    { id: '1', value: '1' },
  ]);

  assert.deepEqual(log, [
    ['fetchOne', 1],
    ['fetchOne', '1'],
    ['fetchOne', 1],
    ['fetchOne', '1'],
  ]);
});

test('does not mutate the input array', async () => {
  const log = [];
  const fetchOne = recordingMock('fetchOne', async (id) => id, log);

  const ids = ['a', 1, 'b'];
  const snapshot = [...ids];

  await collectResults(ids, fetchOne);

  assert.deepEqual(ids, snapshot);
  assert.equal(ids.length, 3);
});

test('final promise remains pending until the last fetch resolves', async () => {
  const log = [];
  const pending = gate();

  const fetchOne = async (id) => {
    log.push([id]);

    if (id === 'first') return 'first';
    if (id === 'last') return pending.promise;

    return id;
  };

  const operation = collectResults(['first', 'last'], fetchOne);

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

    assert.deepEqual(log, [
      ['first'],
      ['last'],
    ]);
    assert.equal(settled, false);
  } finally {
    pending.resolve('last');
  }

  const result = await operation;

  assert.deepEqual(result, [
    { id: 'first', value: 'first' },
    { id: 'last', value: 'last' },
  ]);
});

test('awaits each fetch before starting the next fetch', async () => {
  const log = [];
  const first = gate();
  const second = gate();

  const fetchOne = async (id) => {
    log.push([id]);

    if (id === 'first') return first.promise;
    if (id === 'last') return second.promise;

    return id;
  };

  const operation = collectResults(['first', 'last'], fetchOne);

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

    assert.deepEqual(log, [['first']]);
    assert.equal(settled, false);

    first.resolve('first');
    await setImmediate();

    assert.deepEqual(log, [
      ['first'],
      ['last'],
    ]);
    assert.equal(settled, false);
  } finally {
    second.resolve('last');
  }

  const result = await operation;

  assert.deepEqual(result, [
    { id: 'first', value: 'first' },
    { id: 'last', value: 'last' },
  ]);
});

test('propagates the exact same Error instance and does not call later ids', async () => {
  const log = [];
  const expectedError = new Error('failure');

  const fetchOne = async (id) => {
    log.push([id]);

    if (id === 'first') return 'first';
    if (id === 'second') throw expectedError;
    if (id === 'third') return 'third';

    return id;
  };

  const operation = collectResults(['first', 'second', 'third'], fetchOne);
  const check = assert.rejects(
    operation,
    (actual) => actual === expectedError,
  );
  check.catch(() => {});

  await setImmediate();

  assert.deepEqual(log, [
    ['first'],
    ['second'],
  ]);

  await check;
});
