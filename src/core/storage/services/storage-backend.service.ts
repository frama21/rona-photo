/**
 * The storage backend (TDD §6.1): OPFS primary, IndexedDB fallback, picked once. Used by the storage facade's parts;
 * feature code goes through `storage`.
 */

import { OPFSClient } from "./opfs-client.service"

export const opfs = new OPFSClient()
let backend: "opfs" | "idb" = "idb"
let initialized: Promise<void> | null = null

/**
 * Picks the storage backend (OPFS, else IndexedDB) once and asks the browser to keep the data.
 * @returns A promise that resolves when storage is ready.
 */
export function initStorage(): Promise<void> {
  initialized ??= (async () => {
    backend = (await opfs.initialize()) ? "opfs" : "idb"
    if (navigator.storage?.persist) {
      // Best-effort: ask the browser not to evict our data (PRD §5.5)
      navigator.storage.persist().catch(() => undefined)
    }
  })()
  return initialized
}

/**
 * Asks the browser to keep this site's data (no eviction when the disk runs low, or after weeks unused in Safari).
 * Called from a click so browsers that prompt (Firefox) can; Chrome decides silently.
 * @returns True when storage is persistent, false when refused, null when the browser has no such API.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return null
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return false
  }
}

/**
 * The storage backend in use.
 * @returns `opfs` or `idb`.
 */
export function storageBackend(): "opfs" | "idb" {
  return backend
}

/**
 * IndexedDB key for a file path.
 * @param segments - Directory segments.
 * @param fileName - The file name.
 * @returns The key.
 */
export function idbKey(segments: string[], fileName: string): string {
  return [...segments, fileName].join("/")
}
