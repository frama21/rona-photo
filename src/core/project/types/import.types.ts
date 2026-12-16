import type { ImageRecord } from "@/core/entities/image-record"
import type { ScannedFile } from "@/core/storage/types"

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

/** What bounds a sidecar read from disk (untrusted input), and how its history step is named. */
export interface SidecarRules {
  maxRonaBytes: number
  maxXmpBytes: number
  /** False for JSON nested deeper than the app accepts. */
  isShallow: (value: unknown) => boolean
  newId: () => string
}

/** How one file becomes a photo of a project. */
export interface PhotoImport {
  projectId: string
  /** Keep a copy of the original (browser-storage projects). */
  copyOriginal: boolean
  /** Long edge of the preview in pixels. */
  previewResolution: number
  /** The thumbnails and preview to write. */
  sizes: Array<{ name: string; maxDimension: number }>
  rules: SidecarRules
}

/** Puts the originals of one import where its records say they are. */
export interface OriginalKeeper {
  /** Makes sure the original is there and points the record at it (mutated); throws when it cannot. */
  keep: (record: ImageRecord, scanned: ScannedFile) => Promise<void>
  /** Takes back what `keep` wrote, for a photo that was never added. */
  undo: (record: ImageRecord) => Promise<void>
}

/** One import: whose it is, how hard it may work, and where its photos go. */
export interface ImportRun {
  projectId: string
  /** Aborted to stop; with the reason `IMPORT_LEFT` nothing more is added. */
  signal: AbortSignal
  /** Hashes of the photos already in the project (added to as photos are kept). */
  knownHashes: Set<string>
  /** Skip near duplicates of `knownHashes`. */
  skipDuplicates?: boolean
  /** Photos processed at once. */
  concurrency: number
  process: (scanned: ScannedFile) => Promise<ImageRecord>
  /** Folder projects: run for each photo that is kept, one at a time and before it is added. */
  originals?: OriginalKeeper
  /** Adds photos to their project; false when it is not the open one any more. */
  add: (records: ImageRecord[]) => boolean
  onProgress: (consumed: number, fileName: string) => void
}
