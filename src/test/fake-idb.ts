/** idb-keyval over plain maps. The data hangs on `globalThis`, so it survives `vi.resetModules()` like a page reload. */
type Store = Map<string, unknown>
const g = globalThis as unknown as { __idb?: Map<string, Store> }
g.__idb ??= new Map()

/** Empties every store (a fresh browser profile). */
export const wipeIdb = (): void => g.__idb!.clear()

export const createStore = (db: string, name: string): string => {
  const key = `${db}/${name}`
  if (!g.__idb!.has(key)) g.__idb!.set(key, new Map())
  return key
}
const of = (store: string): Store => g.__idb!.get(store) ?? g.__idb!.set(store, new Map()).get(store)!
/** Handles cannot be structured-cloned here; they are kept as they are, like the browser does. */
const copy = (v: unknown): unknown => {
  try {
    return structuredClone(v)
  } catch {
    return v
  }
}
export const get = async (key: string, store: string) => copy(of(store).get(key))
export const set = async (key: string, value: unknown, store: string) => void of(store).set(key, copy(value))
export const del = async (key: string, store: string) => void of(store).delete(key)
export const delMany = async (ks: string[], store: string) => ks.forEach(k => of(store).delete(k))
export const keys = async (store: string) => [...of(store).keys()]
export const entries = async (store: string) => [...of(store)].map(([k, v]) => [k, copy(v)])
