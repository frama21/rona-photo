/** A step of one photo's export, recorded for Copy diagnostics. */
export type ExportPhase =
  | "prepare"
  | "preflight"
  | "decode"
  | "cache-write"
  | "globals"
  | "render-band"
  | "encode"
  | "write"
  | "deliver"
  | "cleanup"

/** One recorded phase: when it ran, how long it took, and what it held. */
export interface ExportPhaseEvent {
  phase: ExportPhase
  /** Milliseconds since the photo's export started. */
  at: number
  durationMs: number
  /** Estimated live bytes at the end of the phase, when known. */
  liveBytes?: number
  backend?: string
  tileSize?: number
  /** For `render-band`: band index and band count. */
  band?: { n: number; of: number }
  /** Short code of a silent difference from Develop (`match-missing`, `embedded-preview-source`, `cpu-fallback`). */
  warning?: string
  /** Short error code on failure; never a file name. */
  error?: string
}

/** The trace of one photo's export. */
export interface ExportTrace {
  jobId: string
  /** Photo position in the batch (1-based); never its file name. */
  index: number
  megapixels: number
  format: string
  events: ExportPhaseEvent[]
  outcome: "ok" | "failed" | "cancelled" | "running"
}

/** The marker left in sessionStorage while a batch runs, read after a crash reload. */
export interface UnfinishedExportMarker {
  jobId: string
  lastPhase: ExportPhase | null
  index: number
  total: number
}
