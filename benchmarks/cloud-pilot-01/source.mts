export type GraphDisplayOptions = {
  readonly history: boolean
  readonly linkedOnly: boolean
  readonly edgeLabels: boolean
  readonly type: string
  readonly nodesLocked: boolean
}

export const defaultGraphDisplay: GraphDisplayOptions = {
  history: false, linkedOnly: false, edgeLabels: false, type: '', nodesLocked: true,
}

export type GraphPosition = { readonly x: number; readonly y: number }
export type GraphPositions = ReadonlyMap<string, GraphPosition>

function localGraphStorage() {
  try { return window.localStorage } catch { return undefined }
}

function read(storage: Pick<Storage, 'getItem'> | undefined, key: string): unknown {
  try {
    const raw = storage?.getItem(key)
    return raw ? JSON.parse(raw) : undefined
  } catch {
    return undefined
  }
}

function write(storage: Pick<Storage, 'setItem'> | undefined, key: string, value: unknown) {
  try { storage?.setItem(key, JSON.stringify(value)) } catch {
    // The open graph remains usable if local storage is unavailable or full.
  }
}

function graphKey(workspaceId: string, part: 'display' | 'positions') {
  return `stratum.graph.${part}.${workspaceId}`
}

function graphDisplay(saved: unknown): GraphDisplayOptions {
  if (!saved || typeof saved !== 'object') return defaultGraphDisplay
  return {
    history: 'history' in saved && saved.history === true,
    linkedOnly: 'linkedOnly' in saved && saved.linkedOnly === true,
    edgeLabels: 'edgeLabels' in saved && saved.edgeLabels === true,
    type: 'type' in saved && typeof saved.type === 'string' ? saved.type : '',
    nodesLocked: !('nodesLocked' in saved) || saved.nodesLocked !== false,
  }
}

export function readGraphDisplay(workspaceId: string, storage: Pick<Storage, 'getItem'> | undefined = localGraphStorage()): GraphDisplayOptions {
  return graphDisplay(read(storage, graphKey(workspaceId, 'display')))
}

export type LocalGraphDisplay = Pick<GraphDisplayOptions, 'type' | 'history' | 'edgeLabels'>

export function readLocalGraphDisplay(): LocalGraphDisplay {
  const { type, history, edgeLabels } = graphDisplay(read(localGraphStorage(), 'stratum.graph.local-display'))
  return { type, history, edgeLabels }
}

export function writeLocalGraphDisplay(settings: LocalGraphDisplay) {
  write(localGraphStorage(), 'stratum.graph.local-display', settings)
}

export function writeGraphDisplay(workspaceId: string, settings: GraphDisplayOptions,
  storage: Pick<Storage, 'setItem'> | undefined = localGraphStorage()) {
  write(storage, graphKey(workspaceId, 'display'), settings)
}

export function readGraphPositions(workspaceId: string, storage: Pick<Storage, 'getItem'> | undefined = localGraphStorage()): GraphPositions {
  const saved = read(storage, graphKey(workspaceId, 'positions'))
  const positions = new Map<string, GraphPosition>()
  if (!Array.isArray(saved)) return positions
  for (const entry of saved) {
    if (!Array.isArray(entry) || entry.length !== 2) continue
    const id: unknown = entry[0]
    const point: unknown = entry[1]
    if (typeof id !== 'string' || !id.startsWith('file:') || !point || typeof point !== 'object') continue
    if ('x' in point && 'y' in point && typeof point.x === 'number' && typeof point.y === 'number' &&
      Number.isFinite(point.x) && Number.isFinite(point.y)) {
      positions.set(id, { x: point.x, y: point.y })
    }
  }
  return positions
}

export function writeGraphPositions(workspaceId: string, positions: GraphPositions,
  storage: Pick<Storage, 'setItem'> | undefined = localGraphStorage()) {
  write(storage, graphKey(workspaceId, 'positions'), [...positions])
}
