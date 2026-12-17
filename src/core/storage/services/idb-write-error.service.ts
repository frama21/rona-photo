/**
 * A write to browser storage failed (private browsing blocks it). Core only knows the code; the app words it by
 * replacing `describe` (ADR-0058).
 */
export class IdbWriteError extends Error {
  readonly code = "idb-write-failed"
  readonly reason: string
  static describe = (reason: string): string => (reason ? `idb-write-failed: ${reason}` : "idb-write-failed") // NOSONAR: the app replaces it to word the error

  constructor(reason: string) {
    super(IdbWriteError.describe(reason))
    this.name = "IdbWriteError"
    this.reason = reason
  }
}
