import type { ImageRecord } from "@/core/entities/image-record"
import type { PhotoExportJob } from "./export-job.types"

/** `share`: phones and tablets — finished files wait in the export queue and go out through the share sheet. */
export type ExportDestinationKind = "folder" | "downloads" | "source" | "share"

export interface ExportDestination {
  kind: ExportDestinationKind
  /** Required for 'folder'. */
  directory?: FileSystemDirectoryHandle | null
}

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
