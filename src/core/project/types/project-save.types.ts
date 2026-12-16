import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection, ProjectDB } from "@/core/entities/project-db"
import type { ProjectState } from "./edit-change.types"

/** How saving learns that something else wrote the database; registered by the app. */
export interface DbWatch {
  /** Notes the database as it is now as the version this tab knows. */
  stamp: (projectId: string, handle: FileSystemDirectoryHandle | null) => Promise<void>
  /** Whether the database differs from the version this tab knows. */
  changed: (projectId: string, handle: FileSystemDirectoryHandle | null) => Promise<boolean>
  /** Keeps a version that cannot be saved any more as a file, and says so. */
  keepCopy: (db: ProjectDB, handle: FileSystemDirectoryHandle | null) => Promise<boolean>
  /** The save landed but the previous version could not be kept. */
  backupFailed: () => void
}

/** Writes the shared data of a project into its folder's catalog after a save (ADR-0045); it never throws. */
export type CatalogMirror = (
  handle: FileSystemDirectoryHandle,
  images: ImageRecord[],
  collections: Collection[],
  projectId: string
) => Promise<unknown>

/** What saving needs from whoever holds the open project. */
export interface SaverHost {
  /** The open project now, or null before saving was started. */
  current: () => ProjectState | null
  setSaveStatus: (status: "saving" | "saved" | "error") => void
  /** Shows or hides the "changed outside RONA" question. */
  setExternalChange: (changed: boolean) => void
  /** Debounce of a save in ms; longer for large catalogs. */
  debounceMs: number
}
