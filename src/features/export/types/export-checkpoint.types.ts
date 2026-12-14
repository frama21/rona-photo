import type { ExportSettings } from "@/shared/entities/preset"
import type { ExportDestinationKind } from "./export.types"

/** What a running batch leaves in sessionStorage so a reload (or a killed tab) can resume it. */
export interface ExportCheckpoint {
  jobId: string
  /** Photos not finished yet, in batch order; the first one restarts from scratch on resume. */
  remaining: string[]
  total: number
  settings: ExportSettings
  destinationKind: ExportDestinationKind
}
