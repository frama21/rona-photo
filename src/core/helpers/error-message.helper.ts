/**
 * The text of anything that was thrown or rejected. `(err as Error).message` throws itself when the reason is `null`
 * — which is exactly what IndexedDB rejects with when a browser refuses to store a Blob (Safari private browsing) —
 * and that used to turn a storage error into an import that never finished.
 * @param err - Whatever was thrown or rejected.
 * @param fallback - Text used when there is no message.
 * @returns A non-empty message.
 */
export function errorMessage(err: unknown, fallback = "Unknown error"): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === "string" && err) return err
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string" && err.message)
    return err.message
  return fallback
}
