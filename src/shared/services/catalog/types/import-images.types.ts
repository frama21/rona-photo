export interface ImportOptions {
  /** Skip files whose pHash matches an existing image to within a couple of bits (`NEAR_DUPLICATE_MAX_BITS`). */
  skipDuplicates?: boolean
  /** Stops the import: photos already added stay, the one in flight is discarded. */
  signal?: AbortSignal
  /** The project the files belong to (the open one by default): when it is not open any more nothing is imported. */
  projectId?: string
}

export type { ImportSummary } from "@/core/project/types"
