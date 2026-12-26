import test from 'node:test'
import assert from 'node:assert/strict'
import {
  readGraphDisplay,
  readGraphPositions,
  writeGraphDisplay,
  writeGraphPositions,
} from './subject.mts'

function memoryStorage(
  initial: ReadonlyArray<readonly [string, string]> = [],
  failures: { read?: boolean; write?: boolean } = {},
) {
  const values = new Map(initial)
  const reads: string[] = []
  const writes: Array<[string, string]> = []

  return {
    reads,
    writes,
    getItem(key: string) {
      reads.push(key)
      if (failures.read) throw new Error('Storage read failed')
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      writes.push([key, value])
      if (failures.write) throw new Error('Storage write failed')
      values.set(key, value)
    },
  }
}

const defaultDisplay = {
  history: false,
  linkedOnly: false,
  edgeLabels: false,
  type: '',
  nodesLocked: true,
}

test('readGraphDisplay gives defaults for missing, malformed, and unreadable values', () => {
  const key = 'stratum.graph.display.team.alpha'
  const cases = [
    { label: 'missing key', storage: memoryStorage() },
    { label: 'malformed JSON', storage: memoryStorage([[key, '{"history":']]) },
    { label: 'read error', storage: memoryStorage([[key, '{"history":true}']], { read: true }) },
    { label: 'JSON null', storage: memoryStorage([[key, 'null']]) },
    { label: 'JSON primitive', storage: memoryStorage([[key, '"settings"']]) },
    { label: 'missing fields', storage: memoryStorage([[key, '{}']]) },
  ]

  for (const { label, storage } of cases) {
    assert.deepStrictEqual(readGraphDisplay('team.alpha', storage), defaultDisplay, label)
    assert.deepStrictEqual(storage.reads, [key], label)
  }
})

test('readGraphDisplay requires literal booleans and preserves only string types', () => {
  const key = 'stratum.graph.display.team.alpha'
  const cases = [
    {
      raw: '{"history":true,"linkedOnly":true,"edgeLabels":true,"type":"decision","nodesLocked":false}',
      expected: { history: true, linkedOnly: true, edgeLabels: true, type: 'decision', nodesLocked: false },
    },
    {
      raw: '{"history":1,"linkedOnly":"true","edgeLabels":{},"type":42,"nodesLocked":0}',
      expected: defaultDisplay,
    },
    {
      raw: '{"history":false,"linkedOnly":false,"edgeLabels":false,"type":null,"nodesLocked":"false"}',
      expected: defaultDisplay,
    },
    {
      raw: '{"history":true,"linkedOnly":false,"edgeLabels":true,"type":"note","nodesLocked":null}',
      expected: { ...defaultDisplay, history: true, edgeLabels: true, type: 'note' },
    },
  ]

  for (const { raw, expected } of cases) {
    const storage = memoryStorage([[key, raw]])
    assert.deepStrictEqual(readGraphDisplay('team.alpha', storage), expected, raw)
    assert.deepStrictEqual(storage.reads, [key], raw)
  }
})

test('readGraphPositions gives an empty map for missing, malformed, and unreadable values', () => {
  const key = 'stratum.graph.positions.team.alpha'
  const cases = [
    { label: 'missing key', storage: memoryStorage() },
    { label: 'malformed JSON', storage: memoryStorage([[key, '[["file:note",']]) },
    {
      label: 'read error',
      storage: memoryStorage([[key, '[["file:note",{"x":1,"y":2}]]']], { read: true }),
    },
    { label: 'JSON object', storage: memoryStorage([[key, '{"file:note":{"x":1,"y":2}}']]) },
    { label: 'JSON null', storage: memoryStorage([[key, 'null']]) },
  ]

  for (const { label, storage } of cases) {
    assert.deepStrictEqual(readGraphPositions('team.alpha', storage), new Map(), label)
    assert.deepStrictEqual(storage.reads, [key], label)
  }
})

test('readGraphPositions filters malformed entries and keeps valid points in input order', () => {
  const key = 'stratum.graph.positions.team.alpha'
  const raw = `[
    ["file:z.md", {"x":0,"y":-2.5}],
    {"0":"file:array-like.md","1":{"x":1,"y":2},"length":2},
    [42, {"x":1,"y":2}],
    ["prefix-file:wrong.md", {"x":1,"y":2}],
    ["file:short.md"],
    ["file:long.md", {"x":1,"y":2}, false],
    ["file:null.md", null],
    ["file:primitive.md", 17],
    ["file:string-x.md", {"x":"4","y":5}],
    ["file:string-y.md", {"x":4,"y":"5"}],
    ["file:infinite-x.md", {"x":1e309,"y":5}],
    ["file:infinite-y.md", {"x":4,"y":-1e309}],
    ["file:no-x.md", {"y":5}],
    ["file:no-y.md", {"x":4}],
    ["file:a.md", {"x":3.25,"y":0}]
  ]`
  const storage = memoryStorage([[key, raw]])

  const positions = readGraphPositions('team.alpha', storage)
  assert.equal(positions.size, 2)
  assert.deepStrictEqual([...positions], [
    ['file:z.md', { x: 0, y: -2.5 }],
    ['file:a.md', { x: 3.25, y: 0 }],
  ])
  assert.deepStrictEqual(storage.reads, [key])
})

test('readGraphPositions uses the last valid point for a duplicate and retains its order', () => {
  const key = 'stratum.graph.positions.team.alpha'
  const raw = `[
    ["file:z.md", null],
    ["file:b.md", {"x":1,"y":2}],
    ["file:z.md", {"x":3,"y":4}],
    ["file:a.md", {"x":5,"y":6}],
    ["file:b.md", {"x":7,"y":8}],
    ["file:b.md", {"x":9,"y":"10"}]
  ]`
  const storage = memoryStorage([[key, raw]])

  assert.deepStrictEqual([...readGraphPositions('team.alpha', storage)], [
    ['file:b.md', { x: 7, y: 8 }],
    ['file:z.md', { x: 3, y: 4 }],
    ['file:a.md', { x: 5, y: 6 }],
  ])
  assert.deepStrictEqual(storage.reads, [key])
})

test('display settings round-trip independently with exact storage keys and values', () => {
  const storage = memoryStorage()
  const alpha = { history: true, linkedOnly: false, edgeLabels: true, type: 'decision', nodesLocked: false }
  const beta = { history: false, linkedOnly: true, edgeLabels: false, type: 'note', nodesLocked: true }

  writeGraphDisplay('team.alpha', alpha, storage)
  writeGraphDisplay('team.beta', beta, storage)

  assert.deepStrictEqual(storage.writes, [
    ['stratum.graph.display.team.alpha', '{"history":true,"linkedOnly":false,"edgeLabels":true,"type":"decision","nodesLocked":false}'],
    ['stratum.graph.display.team.beta', '{"history":false,"linkedOnly":true,"edgeLabels":false,"type":"note","nodesLocked":true}'],
  ])
  assert.deepStrictEqual(readGraphDisplay('team.beta', storage), beta)
  assert.deepStrictEqual(readGraphDisplay('team.alpha', storage), alpha)
  assert.deepStrictEqual(storage.reads, ['stratum.graph.display.team.beta', 'stratum.graph.display.team.alpha'])
})

test('positions round-trip independently with exact storage keys, values, and order', () => {
  const storage = memoryStorage()
  const alpha = new Map([
    ['file:z.md', { x: -1.5, y: 0 }],
    ['file:a.md', { x: 4, y: 6 }],
  ])
  const beta = new Map([['file:z.md', { x: 8, y: -9 }]])

  writeGraphPositions('team.alpha', alpha, storage)
  writeGraphPositions('team.beta', beta, storage)

  assert.deepStrictEqual(storage.writes, [
    ['stratum.graph.positions.team.alpha', '[["file:z.md",{"x":-1.5,"y":0}],["file:a.md",{"x":4,"y":6}]]'],
    ['stratum.graph.positions.team.beta', '[["file:z.md",{"x":8,"y":-9}]]'],
  ])
  assert.deepStrictEqual([...readGraphPositions('team.beta', storage)], [...beta])
  assert.deepStrictEqual([...readGraphPositions('team.alpha', storage)], [...alpha])
  assert.deepStrictEqual(storage.reads, ['stratum.graph.positions.team.beta', 'stratum.graph.positions.team.alpha'])
})

test('storage write errors do not escape either writer', () => {
  const storage = memoryStorage([], { write: true })
  const positions = new Map([['file:note.md', { x: 1, y: 2 }]])

  assert.doesNotThrow(() => writeGraphDisplay('restricted', defaultDisplay, storage))
  assert.doesNotThrow(() => writeGraphPositions('restricted', positions, storage))
  assert.deepStrictEqual(storage.writes, [
    ['stratum.graph.display.restricted', '{"history":false,"linkedOnly":false,"edgeLabels":false,"type":"","nodesLocked":true}'],
    ['stratum.graph.positions.restricted', '[["file:note.md",{"x":1,"y":2}]]'],
  ])
})
