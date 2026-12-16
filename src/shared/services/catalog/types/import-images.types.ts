import type { ImageRecord } from "@/shared/entities/image-record"

export interface ImportOptions {
  /** Skip files whose pHash matches an existing image to within a couple of bits (`NEAR_DUPLICATE_MAX_BITS`). */
  skipDuplicates?: boolean
  /** Stops the import: photos already added stay, the one in flight is discarded. */
  signal?: AbortSignal
  /** The project the files belong to (the open one by default): when it is not open any more nothing is imported. */
  projectId?: string
}

export interface ImportSummary {
  imported: number
  skippedDuplicates: number
  unsupported: number
  rawCataloged: number
  errors: Array<{ file: string; message: string }>
  /** Ids of the photos added to the catalog (for the background warm-up). */
  importedIds: string[]
  /** The import was cancelled before every file was processed. */
  cancelled: boolean
}

/** One photo's processing, settled so the in-order consumer of an import never sees a rejection. */
export type Processed = { record: ImageRecord } | { error: unknown }
