import type { ExportSettings } from "@/core/entities/preset"
import type { ExportDestinationKind } from "@/core/export/types"

/** What a running batch leaves in sessionStorage so a reload (or a killed tab) can resume it. */
export interface ExportCheckpoint {
  jobId: string
  /** Photos not finished yet, in batch order; the first one restarts from scratch on resume. */
  remaining: string[]
  total: number
  settings: ExportSettings
  destinationKind: ExportDestinationKind
  /** Files written so far: the rest of the batch does not write over them. */
  written?: string[]
}
