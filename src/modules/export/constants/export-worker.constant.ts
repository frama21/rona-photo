/** Error message when the export worker dies mid-job (often an out-of-memory kill). */
export const EXPORT_WORKER_CRASHED = "The export stopped unexpectedly (the browser may have run out of memory)"

/** Error message when this browser cannot run the export worker at all. */
export const EXPORT_WORKER_UNAVAILABLE = "This browser cannot run exports in the background"
