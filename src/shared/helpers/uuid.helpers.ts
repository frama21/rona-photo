/**
 * A random v4 UUID; uses `crypto.randomUUID` where available (it needs a secure context).
 * @returns The UUID.
 */
export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  // Fallback for non-secure contexts
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.trunc(Math.random() * 16) // NOSONAR: fallback only when crypto.randomUUID is unavailable; IDs are not security tokens
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}
