import test from 'node:test'
import assert from 'node:assert/strict'
import {
  readGraphDisplay,
  writeGraphDisplay,
  readGraphPositions,
  writeGraphPositions,
} from './subject.mts'

const displayDefaults = {
  history: false, linkedOnly: false, edgeLabels: false, type: '', nodesLocked: true,
}

function memoryStorage(initial: [string, string][] = []) {
  const values = new Map(initial)
  const reads: string[] = []
  const writes: [string, string][] = []
  return {
    reads,
    writes,
    getItem(key: string) {
      reads.push(key)
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      writes.push([key, value])
      values.set(key, value)
    },
  }
}

test('reads fall back for missing, malformed, or unsuitable stored values', () => {
  for (const raw of [null, '{', 'null', 'true', '{"file:a":{"x":1,"y":2}}']) {
    const storage = memoryStorage(raw === null ? [] : [
      ['stratum.graph.display.draft', raw],
      ['stratum.graph.positions.draft', raw],
    ])
    assert.deepEqual(readGraphDisplay('draft', storage), displayDefaults, String(raw))
    assert.deepEqual(readGraphPositions('draft', storage), new Map(), String(raw))
    assert.deepEqual(storage.reads, [
      'stratum.graph.display.draft',
      'stratum.graph.positions.draft',
    ])
  }
})

test('reads fall back when storage throws', () => {
  const reads: string[] = []
  const storage = {
    getItem(key: string): never {
      reads.push(key)
      throw new Error('read unavailable')
    },
  }
  assert.deepEqual(readGraphDisplay('offline', storage), displayDefaults)
  assert.deepEqual(readGraphPositions('offline', storage), new Map())
  assert.deepEqual(reads, [
    'stratum.graph.display.offline',
    'stratum.graph.positions.offline',
  ])
})

test('display flags, locking, and type use literal values', () => {
  const key = 'stratum.graph.display.team.alpha'
  const storage = memoryStorage([
    [key, '{"history":true,"linkedOnly":true,"edgeLabels":true,"type":"note","nodesLocked":false}'],
  ])
  assert.deepEqual(readGraphDisplay('team.alpha', storage), {
    history: true, linkedOnly: true, edgeLabels: true, type: 'note', nodesLocked: false,
  })

  for (const value of ['false', '"true"', '1', '0', 'null', '[]', '{}']) {
    const raw = `{"history":${value},"linkedOnly":${value},"edgeLabels":${value},"type":${value},"nodesLocked":"false"}`
    const stored = memoryStorage([[key, raw]])
    assert.deepEqual(readGraphDisplay('team.alpha', stored), {
      ...displayDefaults, type: value === '"true"' ? 'true' : '',
    }, value)
    assert.deepEqual(stored.reads, [key])
  }

  for (const value of ['true', '0', 'null', '""', '[]']) {
    const stored = memoryStorage([[key, `{"nodesLocked":${value}}`]])
    assert.deepEqual(readGraphDisplay('team.alpha', stored), displayDefaults, value)
    assert.deepEqual(stored.reads, [key])
  }
  assert.deepEqual(storage.reads, [key])
})

test('positions retain first insertion order and the last valid point per ID', () => {
  const storage = memoryStorage([['stratum.graph.positions.layout', `[
    ["file:z", {"x":1,"y":2}],
    {"0":"file:object","1":{"x":1,"y":2},"length":2},
    ["note:file:wrong-prefix", {"x":1,"y":2}],
    [42, {"x":1,"y":2}],
    ["file:short"],
    ["file:long", {"x":1,"y":2}, "extra"],
    ["file:null", null],
    ["file:string-x", {"x":"1","y":2}],
    ["file:string-y", {"x":1,"y":"2"}],
    ["file:infinite-x", {"x":1e309,"y":2}],
    ["file:infinite-y", {"x":1,"y":-1e309}],
    ["file:missing-y", {"x":1}],
    ["file:a", {"x":0,"y":-3.5}],
    ["file:z", {"x":-4.25,"y":8}],
    ["file:z", {"x":99,"y":"invalid"}],
    ["file:m", {"x":2.5,"y":0}]
  ]`]])
  const positions = readGraphPositions('layout', storage)
  assert.ok(positions instanceof Map)
  assert.deepEqual([...positions], [
    ['file:z', { x: -4.25, y: 8 }],
    ['file:a', { x: 0, y: -3.5 }],
    ['file:m', { x: 2.5, y: 0 }],
  ])
  assert.deepEqual(storage.reads, ['stratum.graph.positions.layout'])
})

test('display writes exact JSON and round-trips independently by workspace', () => {
  const storage = memoryStorage()
  const alpha = { history: true, linkedOnly: false, edgeLabels: true, type: 'note', nodesLocked: false }
  const beta = { history: false, linkedOnly: true, edgeLabels: true, type: 'task', nodesLocked: true }
  writeGraphDisplay('team.alpha', alpha, storage)
  writeGraphDisplay('team.beta', beta, storage)
  assert.deepEqual(storage.writes, [
    ['stratum.graph.display.team.alpha', '{"history":true,"linkedOnly":false,"edgeLabels":true,"type":"note","nodesLocked":false}'],
    ['stratum.graph.display.team.beta', '{"history":false,"linkedOnly":true,"edgeLabels":true,"type":"task","nodesLocked":true}'],
  ])
  assert.deepEqual(readGraphDisplay('team.alpha', storage), alpha)
  assert.deepEqual(readGraphDisplay('team.beta', storage), beta)
  assert.deepEqual(storage.reads, ['stratum.graph.display.team.alpha', 'stratum.graph.display.team.beta'])
})

test('position writes preserve exact JSON order and round-trip independently by workspace', () => {
  const storage = memoryStorage()
  const alpha = new Map([['file:z', { x: -1, y: 2.5 }], ['file:a', { x: 0, y: 4 }]])
  const beta = new Map([['file:z', { x: 7, y: -8 }]])
  writeGraphPositions('team.alpha', alpha, storage)
  writeGraphPositions('team.beta', beta, storage)
  assert.deepEqual(storage.writes, [
    ['stratum.graph.positions.team.alpha', '[["file:z",{"x":-1,"y":2.5}],["file:a",{"x":0,"y":4}]]'],
    ['stratum.graph.positions.team.beta', '[["file:z",{"x":7,"y":-8}]]'],
  ])
  assert.deepEqual([...readGraphPositions('team.alpha', storage)], [...alpha])
  assert.deepEqual([...readGraphPositions('team.beta', storage)], [...beta])
  assert.deepEqual(storage.reads, ['stratum.graph.positions.team.alpha', 'stratum.graph.positions.team.beta'])
})

test('writes attempt storage and swallow storage errors', () => {
  const writes: [string, string][] = []
  const storage = {
    setItem(key: string, value: string): never {
      writes.push([key, value])
      throw new Error('write unavailable')
    },
  }
  assert.doesNotThrow(() => writeGraphDisplay('offline', displayDefaults, storage))
  assert.doesNotThrow(() => writeGraphPositions('offline', new Map(), storage))
  assert.deepEqual(writes, [
    ['stratum.graph.display.offline', '{"history":false,"linkedOnly":false,"edgeLabels":false,"type":"","nodesLocked":true}'],
    ['stratum.graph.positions.offline', '[]'],
  ])
})