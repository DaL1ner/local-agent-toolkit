import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectDistinct } from './subject.mts';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: unknown) => void = () => {};

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    promise,
    resolve,
    reject,
  };
}

async function flushMicrotasks(times = 4): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

test('returns empty array and makes no fetch calls for empty input', async () => {
  const keys: readonly string[] = [];
  const calls: string[] = [];

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct(keys, fetch);

  assert.deepEqual(result, []);
  assert.deepEqual(calls, []);
});

test('returns entries in first-occurrence order for distinct keys', async () => {
  const keys: readonly string[] = ['a', 'b', 'c'];
  const calls: string[] = [];

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return Promise.resolve(key.toUpperCase());
  };

  const result = await collectDistinct(keys, fetch);

  assert.deepEqual(result, [
    { key: 'a', value: 'A' },
    { key: 'b', value: 'B' },
    { key: 'c', value: 'C' },
  ]);
  assert.deepEqual(calls, ['a', 'b', 'c']);
});

test('keeps only the first occurrence of each distinct key', async () => {
  const keys: readonly string[] = ['a', 'b', 'a', 'c', 'b'];
  const calls: string[] = [];

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct(keys, fetch);

  assert.deepEqual(result, [
    { key: 'a', value: 'a' },
    { key: 'b', value: 'b' },
    { key: 'c', value: 'c' },
  ]);
  assert.deepEqual(calls, ['a', 'b', 'c']);
});

test('uses SameValueZero equality for NaN keys', async () => {
  const keys: readonly number[] = [NaN, NaN, 1, NaN];
  const calls: number[] = [];

  const fetch = (key: number): Promise<number> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result.length, 2);
  assert.ok(Number.isNaN(result[0].key));
  assert.ok(Number.isNaN(result[0].value));
  assert.equal(result[1].key, 1);
  assert.equal(result[1].value, 1);
  assert.deepEqual(calls, [NaN, 1]);
});

test('treats +0 and -0 as equal but preserves the first representative', async () => {
  const keys: readonly number[] = [0, -0, 1, -0];
  const calls: number[] = [];

  const fetch = (key: number): Promise<number> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result.length, 2);
  assert.equal(result[0].key, 0);
  assert.equal(result[0].value, 0);
  assert.equal(result[1].key, 1);
  assert.equal(result[1].value, 1);
  assert.deepEqual(calls, [0, 1]);
});

test('preserves -0 as the first representative when -0 appears first', async () => {
  const keys: readonly number[] = [-0, 0, 1];
  const calls: number[] = [];

  const fetch = (key: number): Promise<number> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result.length, 2);
  assert.equal(Object.is(result[0].key, -0), true);
  assert.equal(Object.is(result[0].value, -0), true);
  assert.equal(result[1].key, 1);
  assert.equal(result[1].value, 1);
  assert.deepEqual(calls, [-0, 1]);
});

test('uses object identity for object keys', async () => {
  const a = { id: 1 };
  const b = { id: 1 };
  const c = a;
  const keys: readonly object[] = [a, b, c];
  const calls: object[] = [];

  const fetch = (key: object): Promise<object> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result.length, 2);
  assert.equal(result[0].key, a);
  assert.equal(result[0].value, a);
  assert.equal(result[1].key, b);
  assert.equal(result[1].value, b);
  assert.deepEqual(calls, [a, b]);
});

test('preserves object identity for returned values', async () => {
  const keys: readonly string[] = ['a', 'b'];
  const valueA = { id: 'a' };
  const valueB = { id: 'b' };

  const fetch = (key: string): Promise<object> => {
    if (key === 'a') {
      return Promise.resolve(valueA);
    }
    return Promise.resolve(valueB);
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result[0].value, valueA);
  assert.equal(result[1].value, valueB);
});

test('preserves falsy returned values', async () => {
  const keys: readonly string[] = ['a', 'b', 'c'];

  const fetch = (key: string): Promise<unknown> => {
    if (key === 'a') {
      return Promise.resolve(null);
    }
    if (key === 'b') {
      return Promise.resolve(false);
    }
    return Promise.resolve(0);
  };

  const result = await collectDistinct(keys, fetch);

  assert.deepEqual(result, [
    { key: 'a', value: null },
    { key: 'b', value: false },
    { key: 'c', value: 0 },
  ]);
});

test('awaits each fetch fully before starting the next fetch', async () => {
  const keys: readonly string[] = ['a', 'b', 'c'];
  const calls: string[] = [];
  const deferreds: Deferred<string>[] = [];

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    const deferred = createDeferred<string>();
    deferreds.push(deferred);
    return deferred.promise;
  };

  const promise = collectDistinct(keys, fetch);

  await flushMicrotasks();
  assert.deepEqual(calls, ['a']);

  deferreds[0].resolve('A');
  await flushMicrotasks();
  assert.deepEqual(calls, ['a', 'b']);

  deferreds[1].resolve('B');
  await flushMicrotasks();
  assert.deepEqual(calls, ['a', 'b', 'c']);

  deferreds[2].resolve('C');
  const result = await promise;

  assert.deepEqual(result, [
    { key: 'a', value: 'A' },
    { key: 'b', value: 'B' },
    { key: 'c', value: 'C' },
  ]);
});

test('propagates the same rejection object and stops later calls', async () => {
  const keys: readonly string[] = ['a', 'b', 'c'];
  const calls: string[] = [];
  const deferreds: Deferred<string>[] = [];
  const error = new Error('boom');

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    const deferred = createDeferred<string>();
    deferreds.push(deferred);
    return deferred.promise;
  };

  const promise = collectDistinct(keys, fetch);

  await flushMicrotasks();
  assert.deepEqual(calls, ['a']);

  deferreds[0].reject(error);
  await flushMicrotasks();
  assert.deepEqual(calls, ['a']);

  await assert.rejects(promise, (actual) => actual === error);
});

test('does not retry after rejection', async () => {
  const keys: readonly string[] = ['a', 'b'];
  const calls: string[] = [];
  const deferreds: Deferred<string>[] = [];
  const error = new Error('no retry');

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    const deferred = createDeferred<string>();
    deferreds.push(deferred);
    return deferred.promise;
  };

  const promise = collectDistinct(keys, fetch);

  await flushMicrotasks();
  deferreds[0].reject(error);

  await assert.rejects(promise, (actual) => actual === error);
  await flushMicrotasks();

  assert.deepEqual(calls, ['a']);
});

test('never mutates the input keys array', async () => {
  const keys: readonly string[] = ['a', 'b', 'a'];
  const original = [...keys];

  const fetch = (key: string): Promise<string> => Promise.resolve(key);

  await collectDistinct(keys, fetch);

  assert.deepEqual(keys, original);
});

test('passes exactly one exact argument to fetch', async () => {
  const keys: readonly string[] = ['a', 'b'];
  const calls: Array<[string, ...unknown[]]> = [];

  const fetch = (key: string, ...rest: unknown[]): Promise<string> => {
    calls.push([key, ...rest]);
    return Promise.resolve(key);
  };

  await collectDistinct(keys, fetch);

  assert.deepEqual(calls, [['a'], ['b']]);
});
