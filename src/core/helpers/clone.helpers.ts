import { isDraft, current, type Draft } from "immer"

/**
 * structuredClone that survives immer drafts. Two traps it covers:
 *
 *  1. A draft itself is a Proxy and cannot be structured-cloned.
 *  2. A *plain* container can still hold drafts — `draftArray.filter(...)`
 *     inside a producer returns a plain array of proxies, so `isDraft()` says
 *     false while structuredClone still throws DataCloneError on its elements.
 *     (That exact case silently broke "delete mask": the throw aborted the
 *     whole `set()` and the mask stayed put.)
 *
 * Editor/catalog state is plain JSON data — no Dates, Maps or blobs — so the
 * JSON round-trip is a faithful fallback for case 2.
 * @param value - The value to copy (may be or contain immer drafts).
 * @returns A deep, draft-free copy.
 */
export function deepClone<T>(value: T): T {
  // immer 11 types current() as (draft: Draft<T>) => T; we've runtime-checked isDraft.
  const plain = isDraft(value) ? (current(value as Draft<T>) as T) : value
  try {
    return structuredClone(plain)
  } catch {
    return JSON.parse(JSON.stringify(plain)) as T // NOSONAR: fallback for values structuredClone rejects
  }
}
