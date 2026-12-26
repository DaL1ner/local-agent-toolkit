import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readGraphDisplay,
  writeGraphDisplay,
  readGraphPositions,
  writeGraphPositions,
} from './subject.mts';
import type { GraphDisplayOptions, GraphPositions } from './subject.mts';

type StorageMock = Pick<Storage, 'getItem' | 'setItem'> & {
  calls: Array<{ method: 'getItem' | 'setItem'; key: string; value?: string }>;
};

function createStorageMock(
  items: Record<string, string | null> = {},
  getItemError?: unknown,
  setItemError?: unknown,
): StorageMock {
  const state: Record<string, string | null> = { ...items };
  const calls: Array<{ method: 'getItem' | 'setItem'; key: string; value?: string }> = [];

  const storage: StorageMock = {
    calls,
    getItem(key: string) {
      calls.push({ method: 'getItem', key });
      if (getItemError !== undefined) throw getItemError;
      return state[key] ?? null;
    },
    setItem(key: string, value: string) {
      calls.push({ method: 'setItem', key, value });
      if (setItemError !== undefined) throw setItemError;
      state[key] = value;
    },
  };

  return storage;
}

function assertDisplayDefaults(result: GraphDisplayOptions): void {
  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  });
}

function assertEmptyPositions(result: GraphPositions): void {
  assert.equal(result.size, 0);
  assert.deepEqual([...result.keys()], []);
}

test('readGraphDisplay uses the workspace-specific display key', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: false,
      edgeLabels: true,
      type: 'node',
      nodesLocked: false,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(storage.calls, [
    { method: 'getItem', key: 'stratum.graph.display.ws-1' },
  ]);
  assert.deepEqual(result, {
    history: true,
    linkedOnly: false,
    edgeLabels: true,
    type: 'node',
    nodesLocked: false,
  });
});

test('readGraphDisplay returns defaults when storage is missing', () => {
  const storage = createStorageMock();

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(storage.calls, [
    { method: 'getItem', key: 'stratum.graph.display.ws-1' },
  ]);
  assertDisplayDefaults(result);
});

test('readGraphDisplay returns defaults when JSON is invalid', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': '{ not json',
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(storage.calls, [
    { method: 'getItem', key: 'stratum.graph.display.ws-1' },
  ]);
  assertDisplayDefaults(result);
});

test('readGraphDisplay returns defaults when storage.getItem throws', () => {
  const storage = createStorageMock({}, new Error('storage read failed'));

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(storage.calls, [
    { method: 'getItem', key: 'stratum.graph.display.ws-1' },
  ]);
  assertDisplayDefaults(result);
});

test('readGraphDisplay returns defaults when saved value is not an object', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify('display'),
  });

  const result = readGraphDisplay('ws-1', storage);

  assertDisplayDefaults(result);
});

test('readGraphDisplay treats only literal true as enabled display flags', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: 1,
      linkedOnly: 'true',
      edgeLabels: 'false',
      type: 'node',
      nodesLocked: false,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: 'node',
    nodesLocked: false,
  });
});

test('readGraphDisplay treats only literal false as unlocked nodes', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: true,
      edgeLabels: true,
      type: 'node',
      nodesLocked: false,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: true,
    linkedOnly: true,
    edgeLabels: true,
    type: 'node',
    nodesLocked: false,
  });
});

test('readGraphDisplay keeps nodes locked when nodesLocked is missing or not false', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: true,
      edgeLabels: true,
      type: 'node',
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.equal(result.nodesLocked, true);

  const storage2 = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: true,
      edgeLabels: true,
      type: 'node',
      nodesLocked: 0,
    }),
  });

  const result2 = readGraphDisplay('ws-1', storage2);

  assert.equal(result2.nodesLocked, true);
});

test('readGraphDisplay treats nonstring type as empty', () => {
  const storage = createStorageMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: true,
      edgeLabels: true,
      type: 123,
      nodesLocked: false,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.equal(result.type, '');
});

test('writeGraphDisplay writes the exact workspace-specific display key and serialized value', () => {
  const storage = createStorageMock();
  const settings: GraphDisplayOptions = {
    history: true,
    linkedOnly: false,
    edgeLabels: true,
    type: 'node',
    nodesLocked: false,
  };

  writeGraphDisplay('ws-1', settings, storage);

  assert.deepEqual(storage.calls, [
    {
      method: 'setItem',
      key: 'stratum.graph.display.ws-1',
      value: JSON.stringify(settings),
    },
  ]);
});

test('writeGraphDisplay does not propagate storage.setItem errors', () => {
  const storage = createStorageMock({}, undefined, new Error('storage write failed'));
  const settings: GraphDisplayOptions = {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  };

  assert.doesNotThrow(() => {
    writeGraphDisplay('ws-1', settings, storage);
  });

  assert.deepEqual(storage.calls, [
    {
      method: 'setItem',
      key: 'stratum.graph.display.ws-1',
      value: JSON.stringify(settings),
    },
  ]);
});

test('readGraphPositions uses the workspace-specific positions key', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }],
      ['file:b', { x: 3, y: 4 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual(storage.calls, [
    { method: 'getItem', key: 'stratum.graph.positions.ws-1' },
  ]);
  assert.deepEqual(result, new Map([
    ['file:a', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ]));
  assert.deepEqual([...result.keys()], ['file:a', 'file:b']);
  assert.deepEqual(result.get('file:a'), { x: 1, y: 2 });
  assert.deepEqual(result.get('file:b'), { x: 3, y: 4 });
});

test('readGraphPositions returns an empty map when storage is missing', () => {
  const storage = createStorageMock();

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual(storage.calls, [
    { method: 'getItem', key: 'stratum.graph.positions.ws-1' },
  ]);
  assertEmptyPositions(result);
});

test('readGraphPositions returns an empty map when JSON is invalid', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': '{ not json',
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions returns an empty map when storage.getItem throws', () => {
  const storage = createStorageMock({}, new Error('storage read failed'));

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions returns an empty map when saved value is not an array', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify({
      'file:a': { x: 1, y: 2 },
    }),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions rejects entries that are not length-2 arrays', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }, 'extra'],
      ['file:b'],
      { 0: 'file:array-like', 1: { x: 2, y: 3 }, length: 2 },
      ['file:c', { x: 3, y: 4 }, { x: 5, y: 6 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions rejects nonstring IDs', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      [123, { x: 1, y: 2 }],
      [null, { x: 3, y: 4 }],
      [{ x: 5, y: 6 }, { x: 7, y: 8 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions rejects IDs that do not start with file:', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['a', { x: 1, y: 2 }],
      ['file', { x: 3, y: 4 }],
      ['filex', { x: 5, y: 6 }],
      ['other:file:a', { x: 7, y: 8 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions accepts the exact file: prefix', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual(result, new Map([
    ['file:', { x: 1, y: 2 }],
  ]));
});

test('readGraphPositions rejects null or nonobject points', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', null],
      ['file:b', 'point'],
      ['file:c', 123],
      ['file:d', true],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions rejects string coordinates', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: '1', y: 2 }],
      ['file:b', { x: 1, y: '2' }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions rejects null and missing coordinates', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: null, y: 2 }],
      ['file:b', { x: 1, y: null }],
      ['file:c', { y: 2 }],
      ['file:d', { x: 1 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assertEmptyPositions(result);
});

test('readGraphPositions rejects JSON 1e309 because it parses to Infinity', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': '[[' +
      '"file:x-overflow",{"x":1e309,"y":2}],' +
      '["file:y-overflow",{"x":1,"y":-1e309}],' +
      '["file:valid",{"x":0,"y":2.5}]]',
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [['file:valid', { x: 0, y: 2.5 }]]);
});

test('readGraphPositions preserves valid points and exact order', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:z', { x: -1.5, y: 0 }],
      ['file:b', { x: 3, y: 4 }],
      ['file:c', { x: 5, y: 6 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual(result, new Map([
    ['file:z', { x: -1.5, y: 0 }],
    ['file:b', { x: 3, y: 4 }],
    ['file:c', { x: 5, y: 6 }],
  ]));
  assert.deepEqual([...result.keys()], ['file:z', 'file:b', 'file:c']);
  assert.deepEqual(result.get('file:z'), { x: -1.5, y: 0 });
  assert.deepEqual(result.get('file:b'), { x: 3, y: 4 });
  assert.deepEqual(result.get('file:c'), { x: 5, y: 6 });
});

test('readGraphPositions uses the last valid point for duplicate IDs', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:z', { x: 1, y: 2 }],
      ['file:b', { x: 3, y: 4 }],
      ['file:z', { x: 5, y: 6 }],
      ['file:z', { x: 7, y: 'invalid' }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual(result, new Map([
    ['file:z', { x: 5, y: 6 }],
    ['file:b', { x: 3, y: 4 }],
  ]));
  assert.deepEqual([...result.keys()], ['file:z', 'file:b']);
  assert.deepEqual(result.get('file:z'), { x: 5, y: 6 });
  assert.deepEqual(result.get('file:b'), { x: 3, y: 4 });
});

test('readGraphPositions skips invalid entries while preserving later valid entries', () => {
  const storage = createStorageMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }],
      ['bad', { x: 3, y: 4 }],
      ['file:b', { x: 5, y: 6 }],
      ['file:c', { x: '7', y: 8 }],
      ['file:d', { x: 9, y: 10 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual(result, new Map([
    ['file:a', { x: 1, y: 2 }],
    ['file:b', { x: 5, y: 6 }],
    ['file:d', { x: 9, y: 10 }],
  ]));
  assert.deepEqual([...result.keys()], ['file:a', 'file:b', 'file:d']);
  assert.deepEqual(result.get('file:a'), { x: 1, y: 2 });
  assert.deepEqual(result.get('file:b'), { x: 5, y: 6 });
  assert.deepEqual(result.get('file:d'), { x: 9, y: 10 });
});

test('writeGraphPositions writes the exact workspace-specific positions key and serialized value', () => {
  const storage = createStorageMock();
  const positions: GraphPositions = new Map([
    ['file:z', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ]);

  writeGraphPositions('ws-1', positions, storage);

  assert.deepEqual(storage.calls, [
    {
      method: 'setItem',
      key: 'stratum.graph.positions.ws-1',
      value: JSON.stringify([
        ['file:z', { x: 1, y: 2 }],
        ['file:b', { x: 3, y: 4 }],
      ]),
    },
  ]);
});

test('writeGraphPositions does not propagate storage.setItem errors', () => {
  const storage = createStorageMock({}, undefined, new Error('storage write failed'));
  const positions: GraphPositions = new Map([
    ['file:a', { x: 1, y: 2 }],
  ]);

  assert.doesNotThrow(() => {
    writeGraphPositions('ws-1', positions, storage);
  });

  assert.deepEqual(storage.calls, [
    {
      method: 'setItem',
      key: 'stratum.graph.positions.ws-1',
      value: JSON.stringify([
        ['file:a', { x: 1, y: 2 }],
      ]),
    },
  ]);
});

test('round-trips display settings with independent workspace IDs', () => {
  const storage = createStorageMock();

  const settingsA: GraphDisplayOptions = {
    history: true,
    linkedOnly: false,
    edgeLabels: true,
    type: 'node',
    nodesLocked: false,
  };
  const settingsB: GraphDisplayOptions = {
    history: false,
    linkedOnly: true,
    edgeLabels: false,
    type: 'edge',
    nodesLocked: true,
  };

  writeGraphDisplay('ws-a', settingsA, storage);
  writeGraphDisplay('ws-b', settingsB, storage);

  assert.deepEqual(readGraphDisplay('ws-a', storage), settingsA);
  assert.deepEqual(readGraphDisplay('ws-b', storage), settingsB);

  assert.deepEqual(storage.calls, [
    {
      method: 'setItem',
      key: 'stratum.graph.display.ws-a',
      value: JSON.stringify(settingsA),
    },
    {
      method: 'setItem',
      key: 'stratum.graph.display.ws-b',
      value: JSON.stringify(settingsB),
    },
    { method: 'getItem', key: 'stratum.graph.display.ws-a' },
    { method: 'getItem', key: 'stratum.graph.display.ws-b' },
  ]);
});

test('round-trips positions with independent workspace IDs', () => {
  const storage = createStorageMock();

  const positionsA: GraphPositions = new Map([
    ['file:z', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ]);
  const positionsB: GraphPositions = new Map([
    ['file:z', { x: 5, y: 6 }],
  ]);

  writeGraphPositions('ws-a', positionsA, storage);
  writeGraphPositions('ws-b', positionsB, storage);

  assert.deepEqual([...readGraphPositions('ws-a', storage)], [...positionsA]);
  assert.deepEqual([...readGraphPositions('ws-b', storage)], [...positionsB]);

  assert.deepEqual(storage.calls, [
    {
      method: 'setItem',
      key: 'stratum.graph.positions.ws-a',
      value: JSON.stringify([
        ['file:z', { x: 1, y: 2 }],
        ['file:b', { x: 3, y: 4 }],
      ]),
    },
    {
      method: 'setItem',
      key: 'stratum.graph.positions.ws-b',
      value: JSON.stringify([
        ['file:z', { x: 5, y: 6 }],
      ]),
    },
    { method: 'getItem', key: 'stratum.graph.positions.ws-a' },
    { method: 'getItem', key: 'stratum.graph.positions.ws-b' },
  ]);
});
