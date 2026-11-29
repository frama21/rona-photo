/** One file an MCP export would write. */
export interface BridgeExportFile {
  imageId: string
  /** Path inside the project folder. */
  path: string
  /** A file is already there: the export would replace it (possibly the original itself). */
  exists: boolean
}

export interface BridgeExportPlan {
  files: BridgeExportFile[]
  /** The folder the files land in, relative to the project folder ("" = next to each original). */
  folder: string
}

export interface BridgeExportSummary {
  exported: number
  failed: Array<{ path: string; reason: string }>
  cancelled: boolean
  /** Paths of the files written. */
  files: string[]
}
