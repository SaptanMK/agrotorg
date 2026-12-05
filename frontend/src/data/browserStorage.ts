// Keep changes available within this tab if the browser refuses a write.
const unsaved = new Map<string, unknown>()

export function readLocal(key: string): unknown {
  if (unsaved.has(key)) return unsaved.get(key)
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: unknown, allowInMemory = false) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    unsaved.delete(key)
    return true
  } catch {
    if (allowInMemory) unsaved.set(key, value)
    return false
  }
}

export function withStorageWrite<T>(key: string, operation: () => T): Promise<T> {
  const locks = globalThis.navigator?.locks
  return locks ? locks.request(key, operation) : Promise.resolve().then(operation)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
