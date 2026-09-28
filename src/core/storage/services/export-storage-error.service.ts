/** Thrown when export scratch or output storage fails (quota, private browsing); the UI shows a translated message. */
export class ExportStorageError extends Error {
  constructor(cause: unknown) {
    super("export-storage")
    this.name = "ExportStorageError"
    this.cause = cause
  }
}
