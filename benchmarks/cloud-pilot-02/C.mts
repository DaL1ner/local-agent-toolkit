import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readGraphDisplay,
  writeGraphDisplay,
  readGraphPositions,
  writeGraphPositions,
} from './subject.mts';

type GetItemMock = {
  getItem: (key: string) => string | null;
};

type SetItemMock = {
  setItem: (key: string, value: string) => void;
};

function createGetItemMock(
  values: Record<string, string | null>,
  onGetItem?: (key: string) => void,
): GetItemMock {
  return {
    getItem(key) {
      onGetItem?.(key);
      return values[key] ?? null;
    },
  };
}

function createSetItemMock(
  onSetItem?: (key: string, value: string) => void,
): SetItemMock {
  return {
    setItem(key, value) {
      onSetItem?.(key, value);
    },
  };
}

test('readGraphDisplay returns defaults when storage is missing', () => {
  const seenKeys: string[] = [];
  const storage = createGetItemMock({}, (key) => seenKeys.push(key));

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  });
  assert.deepEqual(seenKeys, ['stratum.graph.display.ws-1']);
});

test('readGraphDisplay reads the exact workspace display key', () => {
  const seenKeys: string[] = [];
  const storage = createGetItemMock(
    { 'stratum.graph.display.ws-1': 'null' },
    (key) => seenKeys.push(key),
  );

  readGraphDisplay('ws-1', storage);

  assert.deepEqual(seenKeys, ['stratum.graph.display.ws-1']);
});

test('readGraphDisplay returns defaults for null storage value', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': null,
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  });
});

test('readGraphDisplay returns defaults for invalid JSON', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': '{ not json',
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  });
});

test('readGraphDisplay returns defaults when getItem throws', () => {
  const seenKeys: string[] = [];
  const storage: GetItemMock = {
    getItem(key) {
      seenKeys.push(key);
      throw new Error('storage read failed');
    },
  };

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  });
  assert.deepEqual(seenKeys, ['stratum.graph.display.ws-1']);
});

test('readGraphDisplay enables flags only for literal true', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: true,
      edgeLabels: true,
      type: 'graph',
      nodesLocked: false,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: true,
    linkedOnly: true,
    edgeLabels: true,
    type: 'graph',
    nodesLocked: false,
  });
});

test('readGraphDisplay treats non-true flags as disabled', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: 1,
      linkedOnly: 'true',
      edgeLabels: 'false',
      type: 'graph',
      nodesLocked: 0,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: 'graph',
    nodesLocked: true,
  });
});

test('readGraphDisplay treats non-string type as empty', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      type: 123,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.equal(result.type, '');
});

test('readGraphDisplay keeps nodes locked unless nodesLocked is literal false', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      nodesLocked: 'false',
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.equal(result.nodesLocked, true);
});

test('writeGraphDisplay writes the exact workspace display key and serialized value', () => {
  const seen: Array<{ key: string; value: string }> = [];
  const storage = createSetItemMock((key, value) => seen.push({ key, value }));

  const settings = {
    history: true,
    linkedOnly: false,
    edgeLabels: true,
    type: 'graph',
    nodesLocked: false,
  };

  writeGraphDisplay('ws-1', settings, storage);

  assert.deepEqual(seen, [
    {
      key: 'stratum.graph.display.ws-1',
      value: '{"history":true,"linkedOnly":false,"edgeLabels":true,"type":"graph","nodesLocked":false}',
    },
  ]);
});

test('writeGraphDisplay does not propagate thrown setItem errors', () => {
  const seenKeys: string[] = [];
  const storage: SetItemMock = {
    setItem(key) {
      seenKeys.push(key);
      throw new Error('storage write failed');
    },
  };

  assert.doesNotThrow(() => {
    writeGraphDisplay('ws-1', {
      history: false,
      linkedOnly: false,
      edgeLabels: false,
      type: '',
      nodesLocked: true,
    }, storage);
  });
  assert.deepEqual(seenKeys, ['stratum.graph.display.ws-1']);
});

test('readGraphPositions returns an empty map when storage is missing', () => {
  const seenKeys: string[] = [];
  const storage = createGetItemMock({}, (key) => seenKeys.push(key));

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
  assert.deepEqual(seenKeys, ['stratum.graph.positions.ws-1']);
});

test('readGraphPositions reads the exact workspace positions key', () => {
  const seenKeys: string[] = [];
  const storage = createGetItemMock(
    { 'stratum.graph.positions.ws-1': 'null' },
    (key) => seenKeys.push(key),
  );

  readGraphPositions('ws-1', storage);

  assert.deepEqual(seenKeys, ['stratum.graph.positions.ws-1']);
});

test('readGraphPositions returns an empty map for invalid JSON', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': '[invalid',
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions returns an empty map when getItem throws', () => {
  const seenKeys: string[] = [];
  const storage: GetItemMock = {
    getItem(key) {
      seenKeys.push(key);
      throw new Error('storage read failed');
    },
  };

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
  assert.deepEqual(seenKeys, ['stratum.graph.positions.ws-1']);
});

test('readGraphPositions returns an empty map when saved value is not an array', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify({
      a: 1,
    }),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions accepts valid positions and preserves order', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:z', { x: 1, y: 2 }],
      ['file:b', { x: 3.5, y: -4 }],
      ['file:c', { x: 0, y: 0 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [
    ['file:z', { x: 1, y: 2 }],
    ['file:b', { x: 3.5, y: -4 }],
    ['file:c', { x: 0, y: 0 }],
  ]);
});

test('readGraphPositions rejects entries that are not length-2 arrays', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }, 'extra'],
      ['file:b'],
      { 0: 'file:d', 1: { x: 1, y: 2 }, length: 2 },
      ['file:c', { x: 1, y: 2 }, { x: 3, y: 4 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects non-string IDs', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      [1, { x: 1, y: 2 }],
      [null, { x: 1, y: 2 }],
      ['file:a', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [['file:a', { x: 1, y: 2 }]]);
});

test('readGraphPositions rejects IDs that do not start with file:', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['a', { x: 1, y: 2 }],
      ['prefix-file:a', { x: 1, y: 2 }],
      ['file:a', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [['file:a', { x: 1, y: 2 }]]);
});

test('readGraphPositions rejects null or non-object points', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', null],
      ['file:b', 'point'],
      ['file:c', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [['file:c', { x: 1, y: 2 }]]);
});

test('readGraphPositions rejects string coordinates', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: '1', y: 2 }],
      ['file:b', { x: 1, y: '2' }],
      ['file:c', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [['file:c', { x: 1, y: 2 }]]);
});

test('readGraphPositions rejects null and missing coordinates', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: null, y: 2 }],
      ['file:b', { x: 1 }],
      ['file:c', { y: 2 }],
      ['file:d', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [['file:d', { x: 1, y: 2 }]]);
});

test('readGraphPositions rejects numeric overflow on either axis', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1':
      '[["file:x",{"x":1e309,"y":2}],["file:y",{"x":1,"y":-1e309}],["file:valid",{"x":1,"y":2}]]',
  });
  assert.deepEqual([...readGraphPositions('ws-1', storage)], [
    ['file:valid', { x: 1, y: 2 }],
  ]);
});

test('readGraphPositions uses the last valid point for duplicate IDs', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }],
      ['file:b', { x: 5, y: 6 }],
      ['file:a', { x: 3, y: 4 }],
      ['file:a', { x: '7', y: 8 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.deepEqual([...result], [
    ['file:a', { x: 3, y: 4 }],
    ['file:b', { x: 5, y: 6 }],
  ]);
});

test('writeGraphPositions writes the exact workspace positions key and serialized value', () => {
  const seen: Array<{ key: string; value: string }> = [];
  const storage = createSetItemMock((key, value) => seen.push({ key, value }));

  const positions = new Map<string, { x: number; y: number }>([
    ['file:z', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ]);

  writeGraphPositions('ws-1', positions, storage);

  assert.deepEqual(seen, [
    {
      key: 'stratum.graph.positions.ws-1',
      value: '[["file:z",{"x":1,"y":2}],["file:b",{"x":3,"y":4}]]',
    },
  ]);
});

test('writeGraphPositions does not propagate thrown setItem errors', () => {
  const seenKeys: string[] = [];
  const storage: SetItemMock = {
    setItem(key) {
      seenKeys.push(key);
      throw new Error('storage write failed');
    },
  };

  assert.doesNotThrow(() => {
    writeGraphPositions('ws-1', new Map(), storage);
  });
  assert.deepEqual(seenKeys, ['stratum.graph.positions.ws-1']);
});

function createWorkspaceStorage() {
  const values = new Map<string, string>();
  const seenKeys: string[] = [];
  return {
    seenKeys,
    getItem(key: string) {
      seenKeys.push(key);
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      seenKeys.push(key);
      values.set(key, value);
    },
  };
}

test('round-trips display settings with independent workspace IDs', () => {
  const storage = createWorkspaceStorage();
  const alpha = { history: true, linkedOnly: false, edgeLabels: true, type: 'note', nodesLocked: false };
  const beta = { history: false, linkedOnly: true, edgeLabels: false, type: 'image', nodesLocked: true };

  writeGraphDisplay('ws-a', alpha, storage);
  writeGraphDisplay('ws-b', beta, storage);

  assert.deepEqual(readGraphDisplay('ws-a', storage), alpha);
  assert.deepEqual(readGraphDisplay('ws-b', storage), beta);
  assert.deepEqual(storage.seenKeys, [
    'stratum.graph.display.ws-a', 'stratum.graph.display.ws-b',
    'stratum.graph.display.ws-a', 'stratum.graph.display.ws-b',
  ]);
});

test('round-trips positions with independent workspace IDs', () => {
  const storage = createWorkspaceStorage();
  const alpha = new Map([['file:shared', { x: 1, y: 2 }], ['file:a', { x: 3, y: 4 }]]);
  const beta = new Map([['file:shared', { x: -5, y: 6 }]]);

  writeGraphPositions('ws-a', alpha, storage);
  writeGraphPositions('ws-b', beta, storage);

  assert.deepEqual([...readGraphPositions('ws-a', storage)], [...alpha]);
  assert.deepEqual([...readGraphPositions('ws-b', storage)], [...beta]);
  assert.deepEqual(storage.seenKeys, [
    'stratum.graph.positions.ws-a', 'stratum.graph.positions.ws-b',
    'stratum.graph.positions.ws-a', 'stratum.graph.positions.ws-b',
  ]);
});
