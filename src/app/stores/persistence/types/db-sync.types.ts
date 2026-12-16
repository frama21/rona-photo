import type { AppStore } from "@/app/stores"
import type { ProjectDB } from "@/shared/entities/project-db"

/** The slice of a Zustand store this module needs (the app store satisfies it, tests can fake it). */
export interface PersistedStore {
  getState: () => AppStore
  subscribe: (listener: (state: AppStore, prev: AppStore) => void) => () => void
}

/** How saving learns that something else wrote the database; registered by the catalog. */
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
