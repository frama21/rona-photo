import type { PhotoExportJob } from "@/core/export/types"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportDestinationKind } from "./export.types"

/** Where a batch writes, and what it must not write over. */
export interface ExportSite {
  kind: ExportDestinationKind
  /** The folder written to; null for downloads and the share queue. */
  root: FileSystemDirectoryHandle | null
  projectRoot: FileSystemDirectoryHandle | null
  /** `root` as a path inside the project folder ("" = the project folder itself), or null when it is elsewhere. */
  folderInProject: string | null
  /** The project's photos by lower-case file name. */
  originals: ReadonlyMap<string, ImageRecord[]>
  /** Lower-case paths the batch has used. */
  taken: Set<string>
}

/** The file one photo is exported to. */
export interface ExportPlace {
  /** Path below the folder written to. */
  path: string
  /** The same file as a path inside the project folder, or null when it is elsewhere. */
  inProject: string | null
  /** A file is there already (an older export): it is replaced. */
  exists: boolean
}

/** An export place made ready for the worker. */
export interface ResolvedTarget {
  place: ExportPlace
  target: PhotoExportJob["target"]
  /** Deletes what a failed photo left. */
  remove: () => Promise<void>
}
