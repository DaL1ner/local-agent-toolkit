import test from 'node:test'
import assert from 'node:assert/strict'
import {
  readGraphDisplay,
  writeGraphDisplay,
  readGraphPositions,
  writeGraphPositions,
} from './subject.mts'

function createStorage(initial: Record<string, string> = {}) {
  const items = new Map<string, string>(Object.entries(initial))
  const getItemCalls: string[] = []
  const setItemCalls: Array<{ key: string; value: string }> = []

  return {
    items,
    getItemCalls,
    setItemCalls,
    getItem(key: string) {
      getItemCalls.push(key)
      return items.get(key) ?? null
    },
    setItem(key: string, value: string) {
      setItemCalls.push({ key, value })
      items.set(key, value)
    },
  }
}

function throwingReadStorage() {
  const getItemCalls: string[] = []
  return {
    getItemCalls,
    getItem(key: string): never {
      getItemCalls.push(key)
      throw new Error('storage read failed')
    },
  }
}

function throwingWriteStorage() {
  const setItemCalls: Array<{ key: string; value: string }> = []
  return {
    setItemCalls,
    setItem(key: string, value: string) {
      setItemCalls.push({ key, value })
      throw new Error('storage write failed')
    },
  }
}

test('readGraphDisplay returns defaults when saved value is missing', () => {
  const storage = createStorage()
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay returns defaults when saved JSON is invalid', () => {
  const storage = createStorage({
    'stratum.graph.display.ws-1': '{ not json',
  })
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay returns defaults when saved JSON is not an object', () => {
  const storage = createStorage({
    'stratum.graph.display.ws-1': JSON.stringify('display'),
  })
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay returns defaults when saved JSON is null', () => {
  const storage = createStorage({
    'stratum.graph.display.ws-1': JSON.stringify(null),
  })
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay enables flags only for literal true', () => {
  const storage = createStorage({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: 'true',
      linkedOnly: 'true',
      edgeLabels: 1,
      type: 'file',
      nodesLocked: false,
    }),
  })
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: 'file',
    nodesLocked: false,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay treats nonstring type as empty', () => {
  const storage = createStorage({
    'stratum.graph.display.ws-1': JSON.stringify({
      history: true,
      linkedOnly: true,
      edgeLabels: true,
      type: 123,
      nodesLocked: false,
    }),
  })
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: true,
    linkedOnly: true,
    edgeLabels: true,
    type: '',
    nodesLocked: false,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay keeps nodesLocked true unless literal false', () => {
  const storage = createStorage({
    'stratum.graph.display.ws-1': JSON.stringify({
      nodesLocked: 0,
    }),
  })
  const result = readGraphDisplay('ws-1', storage)

  assert.equal(result.nodesLocked, true)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('readGraphDisplay returns defaults when storage read throws', () => {
  const storage = throwingReadStorage()
  const result = readGraphDisplay('ws-1', storage)

  assert.deepEqual(result, {
    history: false,
    linkedOnly: false,
    edgeLabels: false,
    type: '',
    nodesLocked: true,
  })
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.display.ws-1'])
})

test('writeGraphDisplay writes serialized display to workspace-specific key', () => {
  const storage = createStorage()
  const settings = {
    history: true,
    linkedOnly: false,
    edgeLabels: true,
    type: 'file',
    nodesLocked: false,
  }

  const serialized = '{"history":true,"linkedOnly":false,"edgeLabels":true,"type":"file","nodesLocked":false}'
  writeGraphDisplay('ws-1', settings, storage)

  assert.deepEqual(storage.setItemCalls, [
    {
      key: 'stratum.graph.display.ws-1',
      value: serialized,
    },
  ])
  assert.equal(storage.items.get('stratum.graph.display.ws-1'), serialized)
})

test('writeGraphDisplay does not propagate storage write failures', () => {
  const storage = throwingWriteStorage()

  assert.doesNotThrow(() => {
    writeGraphDisplay('ws-1', {
      history: false,
      linkedOnly: false,
      edgeLabels: false,
      type: '',
      nodesLocked: true,
    }, storage)
  })
  assert.deepEqual(storage.setItemCalls, [{
    key: 'stratum.graph.display.ws-1',
    value: '{"history":false,"linkedOnly":false,"edgeLabels":false,"type":"","nodesLocked":true}',
  }])
})

test('readGraphPositions returns empty map when saved value is missing', () => {
  const storage = createStorage()
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions returns empty map when saved JSON is invalid', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': '[ not json',
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions returns empty map when saved JSON is not an array', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify({
      'file:a': { x: 1, y: 2 },
    }),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions returns empty map when saved JSON is null', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify(null),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects entries that are not arrays', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      { 0: 'file:a', 1: { x: 1, y: 2 }, length: 2 },
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects entries that are not length 2', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a'],
      ['file:b', { x: 1, y: 2 }, 'extra'],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects nonstring IDs', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      [123, { x: 1, y: 2 }],
      [null, { x: 1, y: 2 }],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects IDs that do not start with file:', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['a', { x: 1, y: 2 }],
      ['file', { x: 1, y: 2 }],
      ['prefix-file:a', { x: 1, y: 2 }],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects null points', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', null],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects nonobject points', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', 'point'],
      ['file:b', 123],
      ['file:c', true],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects missing x or y', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1 }],
      ['file:b', { y: 2 }],
      ['file:c', {}],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects string coordinates', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: '1', y: 2 }],
      ['file:b', { x: 1, y: '2' }],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions rejects JSON 1e309 because it parses to Infinity', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': '[["file:a",{"x":1e309,"y":2}],["file:b",{"x":1,"y":-1e309}],["file:c",{"x":0,"y":-2.5}]]',
  })
  const result = readGraphPositions('ws-1', storage)

  assert.deepEqual([...result.entries()], [['file:c', { x: 0, y: -2.5 }]])
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions preserves valid points and exact order', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:z', { x: 1, y: 2 }],
      ['file:b', { x: 3, y: 4 }],
      ['file:', { x: 5, y: 6 }],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.deepEqual([...result.entries()], [
    ['file:z', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
    ['file:', { x: 5, y: 6 }],
  ])
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions skips invalid entries while preserving valid order', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }],
      ['bad', { x: 3, y: 4 }],
      ['file:b', { x: 5, y: 6 }],
      ['file:c', { x: '7', y: 8 }],
      ['file:d', { x: 9, y: 10 }],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.deepEqual([...result.entries()], [
    ['file:a', { x: 1, y: 2 }],
    ['file:b', { x: 5, y: 6 }],
    ['file:d', { x: 9, y: 10 }],
  ])
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions uses last valid point for duplicate IDs', () => {
  const storage = createStorage({
    'stratum.graph.positions.ws-1': JSON.stringify([
      ['file:a', { x: 1, y: 2 }],
      ['file:b', { x: 3, y: 4 }],
      ['file:a', { x: 5, y: 6 }],
      ['file:a', { x: 7, y: '8' }],
    ]),
  })
  const result = readGraphPositions('ws-1', storage)

  assert.deepEqual([...result.entries()], [
    ['file:a', { x: 5, y: 6 }],
    ['file:b', { x: 3, y: 4 }],
  ])
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('readGraphPositions returns empty map when storage read throws', () => {
  const storage = throwingReadStorage()
  const result = readGraphPositions('ws-1', storage)

  assert.equal(result.size, 0)
  assert.deepEqual(storage.getItemCalls, ['stratum.graph.positions.ws-1'])
})

test('writeGraphPositions writes serialized positions to workspace-specific key', () => {
  const storage = createStorage()
  const positions = new Map<string, { x: number; y: number }>([
    ['file:z', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ])

  const serialized = '[["file:z",{"x":1,"y":2}],["file:b",{"x":3,"y":4}]]'
  writeGraphPositions('ws-1', positions, storage)

  assert.deepEqual(storage.setItemCalls, [
    {
      key: 'stratum.graph.positions.ws-1',
      value: serialized,
    },
  ])
  assert.equal(
    storage.items.get('stratum.graph.positions.ws-1'),
    serialized,
  )
})

test('writeGraphPositions writes empty array for empty positions', () => {
  const storage = createStorage()
  const positions = new Map<string, { x: number; y: number }>()

  writeGraphPositions('ws-1', positions, storage)

  assert.deepEqual(storage.setItemCalls, [
    {
      key: 'stratum.graph.positions.ws-1',
      value: JSON.stringify([]),
    },
  ])
})

test('writeGraphPositions does not propagate storage write failures', () => {
  const storage = throwingWriteStorage()
  const positions = new Map<string, { x: number; y: number }>([
    ['file:a', { x: 1, y: 2 }],
  ])

  assert.doesNotThrow(() => {
    writeGraphPositions('ws-1', positions, storage)
  })
  assert.deepEqual(storage.setItemCalls, [{
    key: 'stratum.graph.positions.ws-1',
    value: '[["file:a",{"x":1,"y":2}]]',
  }])
})

test('round-trips display settings with independent workspace IDs', () => {
  const storage = createStorage()
  const settings = {
    history: true,
    linkedOnly: true,
    edgeLabels: false,
    type: 'file',
    nodesLocked: false,
  }

  const otherSettings = {
    history: false,
    linkedOnly: false,
    edgeLabels: true,
    type: 'folder',
    nodesLocked: true,
  }
  writeGraphDisplay('ws-a', settings, storage)
  writeGraphDisplay('ws-b', otherSettings, storage)
  assert.deepEqual(readGraphDisplay('ws-a', storage), settings)
  assert.deepEqual(readGraphDisplay('ws-b', storage), otherSettings)
  assert.deepEqual(storage.setItemCalls, [
    { key: 'stratum.graph.display.ws-a', value: JSON.stringify(settings) },
    { key: 'stratum.graph.display.ws-b', value: JSON.stringify(otherSettings) },
  ])
  assert.deepEqual(storage.getItemCalls, [
    'stratum.graph.display.ws-a',
    'stratum.graph.display.ws-b',
  ])
})

test('round-trips positions with independent workspace IDs', () => {
  const storage = createStorage()
  const positions = new Map<string, { x: number; y: number }>([
    ['file:a', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ])

  const otherPositions = new Map([['file:a', { x: -3, y: 0 }]])
  writeGraphPositions('ws-a', positions, storage)
  writeGraphPositions('ws-b', otherPositions, storage)
  assert.deepEqual([...readGraphPositions('ws-a', storage).entries()], [
    ['file:a', { x: 1, y: 2 }],
    ['file:b', { x: 3, y: 4 }],
  ])
  assert.deepEqual([...readGraphPositions('ws-b', storage).entries()], [
    ['file:a', { x: -3, y: 0 }],
  ])
  assert.deepEqual(storage.setItemCalls, [
    { key: 'stratum.graph.positions.ws-a', value: '[["file:a",{"x":1,"y":2}],["file:b",{"x":3,"y":4}]]' },
    { key: 'stratum.graph.positions.ws-b', value: '[["file:a",{"x":-3,"y":0}]]' },
  ])
  assert.deepEqual(storage.getItemCalls, [
    'stratum.graph.positions.ws-a',
    'stratum.graph.positions.ws-b',
  ])
})
