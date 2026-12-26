import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectDistinct} from './subject.mts';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve: (value: T) => void;
  let reject: (reason: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {promise, resolve, reject};
}

function assertSameValueZero(actual: unknown, expected: unknown): void {
  assert.equal(Object.is(actual, expected), true, `expected SameValueZero equality: ${String(actual)} !== ${String(expected)}`);
}

test('empty input returns empty array and makes no fetch calls', async () => {
  const calls: string[] = [];
  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct([], fetch);

  assert.deepEqual(result, []);
  assert.equal(calls.length, 0);
});

test('single key returns exact key and value', async () => {
  const calls: string[] = [];
  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return Promise.resolve(`value-${key}`);
  };

  const result = await collectDistinct(['a'], fetch);

  assert.equal(result.length, 1);
  assert.equal(result[0].key, 'a');
  assert.equal(result[0].value, 'value-a');
  assert.deepEqual(calls, ['a']);
});

test('processes first occurrence of each distinct key in input order', async () => {
  const calls: string[] = [];
  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return Promise.resolve(key.toUpperCase());
  };

  const result = await collectDistinct(['a', 'b', 'a', 'c', 'b'], fetch);

  assert.equal(result.length, 3);
  assert.equal(result[0].key, 'a');
  assert.equal(result[0].value, 'A');
  assert.equal(result[1].key, 'b');
  assert.equal(result[1].value, 'B');
  assert.equal(result[2].key, 'c');
  assert.equal(result[2].value, 'C');
  assert.deepEqual(calls, ['a', 'b', 'c']);
});

test('uses object identity for object keys', async () => {
  const a = {id: 'a'};
  const b = {id: 'b'};
  const c = {id: 'c'};
  const keys = [a, b, a, c, b];
  const calls: unknown[] = [];

  const fetch = (key: object): Promise<string> => {
    calls.push(key);
    return Promise.resolve('value');
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result.length, 3);
  assert.equal(result[0].key, a);
  assert.equal(result[1].key, b);
  assert.equal(result[2].key, c);
  assert.equal(calls.length, 3);
  assert.equal(calls[0], a);
  assert.equal(calls[1], b);
  assert.equal(calls[2], c);
});

test('treats NaN as equal to NaN and preserves NaN key', async () => {
  const calls: number[] = [];
  const fetch = (key: number): Promise<number> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct([NaN, NaN, Number.NaN], fetch);

  assert.equal(result.length, 1);
  assert.ok(Number.isNaN(result[0].key));
  assert.ok(Number.isNaN(result[0].value));
  assert.equal(calls.length, 1);
  assert.ok(Number.isNaN(calls[0]));
});

test('treats +0 and -0 as equal but preserves the first representative', async () => {
  const calls: number[] = [];
  const fetch = (key: number): Promise<number> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct([-0, +0, 0], fetch);

  assert.equal(result.length, 1);
  assertSameValueZero(result[0].key, -0);
  assertSameValueZero(result[0].value, -0);
  assert.equal(calls.length, 1);
  assertSameValueZero(calls[0], -0);
});

test('preserves +0 when +0 is the first representative', async () => {
  const calls: number[] = [];
  const fetch = (key: number): Promise<number> => {
    calls.push(key);
    return Promise.resolve(key);
  };

  const result = await collectDistinct([+0, -0, 0], fetch);

  assert.equal(result.length, 1);
  assertSameValueZero(result[0].key, +0);
  assertSameValueZero(result[0].value, +0);
  assert.equal(calls.length, 1);
  assertSameValueZero(calls[0], +0);
});

test('preserves falsy returned values', async () => {
  const values: unknown[] = [false, 0, '', null, undefined];
  const calls: string[] = [];
  const fetch = (key: string): Promise<unknown> => {
    calls.push(key);
    return Promise.resolve(values[calls.length - 1]);
  };

  const result = await collectDistinct(['a', 'b', 'c', 'd', 'e'], fetch);

  assert.equal(result.length, 5);
  assert.equal(result[0].value, false);
  assert.equal(result[1].value, 0);
  assert.equal(result[2].value, '');
  assert.equal(result[3].value, null);
  assert.equal(result[4].value, undefined);
  assert.deepEqual(calls, ['a', 'b', 'c', 'd', 'e']);
});

test('preserves object value identity', async () => {
  const value = {payload: 'same'};
  const calls: string[] = [];
  const fetch = (key: string): Promise<object> => {
    calls.push(key);
    return Promise.resolve(value);
  };

  const result = await collectDistinct(['a'], fetch);

  assert.equal(result.length, 1);
  assert.equal(result[0].value, value);
  assert.deepEqual(calls, ['a']);
});

test('awaits each fetch fully before starting the next', async () => {
  const keys = ['a', 'b'];
  const calls: string[] = [];
  const deferredA = createDeferred<string>();
  const deferredB = createDeferred<string>();

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return key === 'a' ? deferredA.promise : deferredB.promise;
  };

  const resultPromise = collectDistinct(keys, fetch);

  try {
    await Promise.resolve();
    assert.equal(calls.length, 1);
    assert.equal(calls[0], 'a');

    deferredA.resolve('A');
    await Promise.resolve();
    assert.equal(calls.length, 2);
    assert.equal(calls[1], 'b');

    deferredB.resolve('B');
    const result = await resultPromise;

    assert.equal(result.length, 2);
    assert.equal(result[0].key, 'a');
    assert.equal(result[0].value, 'A');
    assert.equal(result[1].key, 'b');
    assert.equal(result[1].value, 'B');
  } finally {
    deferredA.resolve('A');
    deferredB.resolve('B');
  }
});

test('does not resolve before the final fetch completes', async () => {
  const keys = ['a', 'b'];
  const calls: string[] = [];
  const deferredA = createDeferred<string>();
  const deferredB = createDeferred<string>();

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return key === 'a' ? deferredA.promise : deferredB.promise;
  };

  const resultPromise = collectDistinct(keys, fetch);

  try {
    await Promise.resolve();
    deferredA.resolve('A');
    await Promise.resolve();
    assert.equal(calls.length, 2);

    let settled = false;
    const settle = resultPromise.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      }
    );

    await Promise.resolve();
    assert.equal(settled, false);

    deferredB.resolve('B');
    await settle;
    assert.equal(settled, true);
  } finally {
    deferredA.resolve('A');
    deferredB.resolve('B');
  }
});

test('propagates the same rejection object and stops later calls', async () => {
  const keys = ['a', 'b', 'c'];
  const calls: string[] = [];
  const error = new Error('boom');
  const deferredA = createDeferred<string>();
  const deferredB = createDeferred<string>();
  const deferredC = createDeferred<string>();

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    if (key === 'a') return deferredA.promise;
    if (key === 'b') return deferredB.promise;
    return deferredC.promise;
  };

  const resultPromise = collectDistinct(keys, fetch);

  try {
    await Promise.resolve();
    assert.equal(calls.length, 1);
    assert.equal(calls[0], 'a');

    deferredA.reject(error);
    await assert.rejects(resultPromise, (actual: unknown) => actual === error);

    await Promise.resolve();
    assert.equal(calls.length, 1);
  } finally {
    deferredA.reject(error);
    deferredB.resolve('B');
    deferredC.resolve('C');
  }
});

test('does not retry after rejection', async () => {
  const keys = ['a', 'b'];
  const calls: string[] = [];
  const error = new Error('no retry');
  const deferredA = createDeferred<string>();
  const deferredB = createDeferred<string>();

  const fetch = (key: string): Promise<string> => {
    calls.push(key);
    return key === 'a' ? deferredA.promise : deferredB.promise;
  };

  const resultPromise = collectDistinct(keys, fetch);

  try {
    await Promise.resolve();
    deferredA.reject(error);
    await assert.rejects(resultPromise, (actual: unknown) => actual === error);

    await Promise.resolve();
    assert.deepEqual(calls, ['a']);
  } finally {
    deferredA.reject(error);
    deferredB.resolve('B');
  }
});

test('never mutates the input array', async () => {
  const a = {id: 'a'};
  const b = {id: 'b'};
  const keys = [a, b, a, b];
  const calls: unknown[] = [];

  const fetch = (key: object): Promise<string> => {
    calls.push(key);
    return Promise.resolve('value');
  };

  const result = await collectDistinct(keys, fetch);

  assert.equal(result.length, 2);
  assert.equal(keys.length, 4);
  assert.equal(keys[0], a);
  assert.equal(keys[1], b);
  assert.equal(keys[2], a);
  assert.equal(keys[3], b);
  assert.equal(calls.length, 2);
  assert.equal(calls[0], a);
  assert.equal(calls[1], b);
});
