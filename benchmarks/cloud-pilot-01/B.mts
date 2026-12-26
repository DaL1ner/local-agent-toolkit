import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readGraphDisplay,
  writeGraphDisplay,
  readGraphPositions,
  writeGraphPositions,
} from './subject.mts';

type GetItemMock = {
  calls: Array<{ key: string }>;
  getItem: (key: string) => string | null;
};

type SetItemMock = {
  calls: Array<{ key: string; value: string }>;
  setItem: (key: string, value: string) => void;
};

function createGetItemMock(values: Record<string, string | null>): GetItemMock {
  const calls: Array<{ key: string }> = [];
  const getItem = (key: string): string | null => {
    calls.push({ key });
    return values[key] ?? null;
  };
  return { calls, getItem };
}

function createSetItemMock(
  onSet?: (key: string, value: string) => void,
): SetItemMock {
  const calls: Array<{ key: string; value: string }> = [];
  const setItem = (key: string, value: string): void => {
    calls.push({ key, value });
    onSet?.(key, value);
  };
  return { calls, setItem };
}

test('readGraphDisplay returns defaults when only another workspace has stored data', () => {
  const storage = createGetItemMock({ 'stratum.graph.display.ws-2': '{"history":true}' });
  assert.deepEqual(readGraphDisplay('ws-1', storage), {
    history: false, linkedOnly: false, edgeLabels: false, type: '', nodesLocked: true,
  });
  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.display.ws-1' }]);
});

test('readGraphDisplay returns defaults when getItem throws', () => {
  const keys: string[] = [];
  const storage = {
    getItem(key: string): never {
      keys.push(key);
      throw new Error('storage unavailable');
    },
  };
  assert.deepEqual(readGraphDisplay('ws-1', storage), {
    history: false, linkedOnly: false, edgeLabels: false, type: '', nodesLocked: true,
  });
  assert.deepEqual(keys, ['stratum.graph.display.ws-1']);
});

test('readGraphDisplay uses the exact workspace display key', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({ history: true }),
  });

  assert.equal(readGraphDisplay('ws-1', storage).history, true);

  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.display.ws-1' }]);
});

test('readGraphDisplay returns defaults for missing key', () => {
  const storage = createGetItemMock({});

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

test('readGraphDisplay returns defaults for non-object JSON', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify('display'),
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

test('readGraphDisplay returns defaults for null JSON', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': 'null',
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

test('readGraphDisplay enables flags only for literal true', () => {
  for (const [value, expected] of [
    [true, true], [false, false], ['true', false], [1, false],
  ] as const) {
    const storage = createGetItemMock({
      'stratum.graph.display.ws-1': JSON.stringify({
        history: value, linkedOnly: value, edgeLabels: value, type: 'file', nodesLocked: false,
      }),
    });
    assert.deepEqual(readGraphDisplay('ws-1', storage), {
      history: expected, linkedOnly: expected, edgeLabels: expected, type: 'file', nodesLocked: false,
    }, JSON.stringify(value));
  }
});

test('readGraphDisplay keeps nodesLocked true unless literal false', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      nodesLocked: true,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.equal(result.nodesLocked, true);

  const storageMissing = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({}),
  });

  const resultMissing = readGraphDisplay('ws-1', storageMissing);

  assert.equal(resultMissing.nodesLocked, true);

  const storageNonFalse = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      nodesLocked: 'false',
    }),
  });

  const resultNonFalse = readGraphDisplay('ws-1', storageNonFalse);

  assert.equal(resultNonFalse.nodesLocked, true);

  const storageZero = createGetItemMock({ 'stratum.graph.display.ws-1': '{"nodesLocked":0}' });
  assert.equal(readGraphDisplay('ws-1', storageZero).nodesLocked, true);
});

test('readGraphDisplay treats nonstring type as empty', () => {
  const storage = createGetItemMock({
    'stratum.graph.display.ws-1': JSON.stringify({
      type: 123,
    }),
  });

  const result = readGraphDisplay('ws-1', storage);

  assert.equal(result.type, '');
});

test('writeGraphDisplay writes the exact workspace display key and serialized value', () => {
  const storage = createSetItemMock();
  const settings = {
    history: true,
    linkedOnly: false,
    edgeLabels: true,
    type: 'file',
    nodesLocked: false,
  };

  writeGraphDisplay('ws-1', settings, storage);

  assert.deepEqual(storage.calls, [
    {
      key: 'stratum.graph.display.ws-1',
      value: '{"history":true,"linkedOnly":false,"edgeLabels":true,"type":"file","nodesLocked":false}',
    },
  ]);
});

test('writeGraphDisplay does not propagate setItem failures', () => {
  const storage = createSetItemMock(() => {
    throw new Error('storage full');
  });
  assert.doesNotThrow(() => writeGraphDisplay('ws-1', {
    history: false, linkedOnly: false, edgeLabels: false, type: '', nodesLocked: true,
  }, storage));
  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.display.ws-1', value: '{"history":false,"linkedOnly":false,"edgeLabels":false,"type":"","nodesLocked":true}' }]);
});

test('writeGraphDisplay serializes defaults', () => {
  const storage = createSetItemMock();
  writeGraphDisplay('ws-1', {
    history: false, linkedOnly: false, edgeLabels: false, type: '', nodesLocked: true,
  }, storage);
  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.display.ws-1', value: '{"history":false,"linkedOnly":false,"edgeLabels":false,"type":"","nodesLocked":true}' }]);
});

test('readGraphPositions returns an empty map when only another workspace has stored data', () => {
  const storage = createGetItemMock({ 'stratum.graph.positions.ws-2': '[["file:a",{"x":1,"y":2}]]' });
  assert.deepEqual(readGraphPositions('ws-1', storage), new Map());
  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.positions.ws-1' }]);
});

test('readGraphPositions returns an empty map when getItem throws', () => {
  const keys: string[] = [];
  const storage = {
    getItem(key: string): never {
      keys.push(key);
      throw new Error('storage unavailable');
    },
  };
  assert.deepEqual(readGraphPositions('ws-1', storage), new Map());
  assert.deepEqual(keys, ['stratum.graph.positions.ws-1']);
});

test('readGraphPositions uses the exact workspace positions key', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([['file:a', { x: 1, y: 2 }]]),
  });

  assert.deepEqual([...readGraphPositions('ws-1', storage)], [['file:a', { x: 1, y: 2 }]]);

  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.positions.ws-1' }]);
});

test('readGraphPositions returns an empty map for missing key', () => {
  const storage = createGetItemMock({});

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions returns an empty map for invalid JSON', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': '[invalid',
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions returns an empty map for non-array JSON', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify({ file: 'a' }),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects entries that are not length-2 arrays', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a'],
      ['file:a', { x: 1, y: 2 }, 'extra'],
      'file:a',
      null,
      { id: 'file:a', point: { x: 1, y: 2 } },
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects non-string IDs', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      [123, { x: 1, y: 2 }],
      [null, { x: 1, y: 2 }],
      [{}, { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects IDs that do not start with file:', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['a', { x: 1, y: 2 }],
      ['file', { x: 1, y: 2 }],
      ['prefix-file:a', { x: 1, y: 2 }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects null or non-object points', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', null],
      ['file:a', 'point'],
      ['file:a', 123],
      ['file:a', []],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects missing or non-numeric coordinates', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1 }],
      ['file:a', { y: 2 }],
      ['file:a', { x: '1', y: 2 }],
      ['file:a', { x: 1, y: '2' }],
      ['file:a', { x: null, y: 2 }],
      ['file:a', { x: 1, y: null }],
    ]),
  });

  const result = readGraphPositions('ws-1', storage);

  assert.equal(result.size, 0);
});

test('readGraphPositions rejects nonfinite coordinates', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': '[["file:x",{"x":-1e309,"y":2}],["file:y",{"x":1,"y":-1e309}]]',
  });
  assert.deepEqual(readGraphPositions('ws-1', storage), new Map());
});

test('readGraphPositions rejects JSON 1e309 because it parses to Infinity', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': '[["file:x",{"x":1e309,"y":2}],["file:valid",{"x":0,"y":-1.5}],["file:y",{"x":1,"y":1e309}]]',
  });
  assert.deepEqual([...readGraphPositions('ws-1', storage)], [['file:valid', { x: 0, y: -1.5 }]]);
});

test('readGraphPositions preserves valid points and exact order', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': '[["file:z",{"x":1,"y":2}],["file:",{"x":3,"y":4}],["file:a",{"x":5,"y":6}]]',
  });
  assert.deepEqual([...readGraphPositions('ws-1', storage)], [
    ['file:z', { x: 1, y: 2 }],
    ['file:', { x: 3, y: 4 }],
    ['file:a', { x: 5, y: 6 }],
  ]);
});

test('readGraphPositions uses the last valid point for duplicate IDs', () => {
  const storage = createGetItemMock({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:z', { x: 1, y: 2 }],
      ['file:a', { x: 3, y: 4 }],
      ['file:z', { x: 5, y: 6 }],
      ['file:z', { x: 'bad', y: 8 }],
    ]),
  });
  assert.deepEqual([...readGraphPositions('ws-1', storage)], [
    ['file:z', { x: 5, y: 6 }],
    ['file:a', { x: 3, y: 4 }],
  ]);
});

test('writeGraphPositions writes the exact workspace positions key and serialized value', () => {
  const storage = createSetItemMock();
  const positions = new Map([
    ['file:z', { x: 1, y: 2 }],
    ['file:a', { x: 3, y: 4 }],
  ]);
  writeGraphPositions('ws-1', positions, storage);
  assert.deepEqual(storage.calls, [{
    key: 'stratum.graph.positions.ws-1',
    value: '[["file:z",{"x":1,"y":2}],["file:a",{"x":3,"y":4}]]',
  }]);
});

test('writeGraphPositions does not propagate setItem failures', () => {
  const storage = createSetItemMock(() => {
    throw new Error('storage full');
  });
  assert.doesNotThrow(() => writeGraphPositions('ws-1', new Map(), storage));
  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.positions.ws-1', value: '[]' }]);
});

test('writeGraphPositions serializes an empty map', () => {
  const storage = createSetItemMock();
  writeGraphPositions('ws-1', new Map(), storage);
  assert.deepEqual(storage.calls, [{ key: 'stratum.graph.positions.ws-1', value: '[]' }]);
});

function createWorkspaceStorage() {
  const values = new Map<string, string>();
  const readKeys: string[] = [];
  const writes = createSetItemMock((key, value) => values.set(key, value));
  return {
    ...writes,
    readKeys,
    getItem(key: string): string | null {
      readKeys.push(key);
      return values.get(key) ?? null;
    },
  };
}

test('round-trips display settings with independent workspace IDs', () => {
  const storage = createWorkspaceStorage();
  const first = { history: true, linkedOnly: true, edgeLabels: false, type: 'file', nodesLocked: false };
  const second = { history: false, linkedOnly: false, edgeLabels: true, type: 'note', nodesLocked: true };

  writeGraphDisplay('ws-a', first, storage);
  writeGraphDisplay('ws-b', second, storage);

  assert.deepEqual(readGraphDisplay('ws-b', storage), second);
  assert.deepEqual(readGraphDisplay('ws-a', storage), first);
  assert.deepEqual(storage.calls, [
    {
      key: 'stratum.graph.display.ws-a',
      value: '{"history":true,"linkedOnly":true,"edgeLabels":false,"type":"file","nodesLocked":false}',
    },
    {
      key: 'stratum.graph.display.ws-b',
      value: '{"history":false,"linkedOnly":false,"edgeLabels":true,"type":"note","nodesLocked":true}',
    },
  ]);
  assert.deepEqual(storage.readKeys, ['stratum.graph.display.ws-b', 'stratum.graph.display.ws-a']);
});

test('round-trips positions with independent workspace IDs', () => {
  const storage = createWorkspaceStorage();
  const first = new Map([
    ['file:z', { x: 1, y: 2 }],
    ['file:a', { x: 3, y: 4 }],
  ]);
  const second = new Map([['file:z', { x: -1, y: 0 }]]);

  writeGraphPositions('ws-a', first, storage);
  writeGraphPositions('ws-b', second, storage);

  assert.deepEqual([...readGraphPositions('ws-b', storage)], [...second]);
  assert.deepEqual([...readGraphPositions('ws-a', storage)], [...first]);
  assert.deepEqual(storage.calls, [
    { key: 'stratum.graph.positions.ws-a', value: '[["file:z",{"x":1,"y":2}],["file:a",{"x":3,"y":4}]]' },
    { key: 'stratum.graph.positions.ws-b', value: '[["file:z",{"x":-1,"y":0}]]' },
  ]);
  assert.deepEqual(storage.readKeys, ['stratum.graph.positions.ws-b', 'stratum.graph.positions.ws-a']);
});
