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
