/**
 * Connects the project saver to the catalog. It runs when the first project loads, not at startup: there is nothing to
 * save before that, and the saver, the edit journal and the project database stay out of the first download.
 */
import { useAppStore } from "@/app/stores"
import {
  flushProjectSave,
  registerCatalogSync,
  registerDbWatch,
  registerDirHandleResolver,
  startPersistence
} from "@/app/stores/persistence"
import { syncCatalog } from "./catalog-sync.service"
import { projectDbChanged, stampProjectDb } from "./db-watch.service"
import { keepLosingVersion, warnBackupFailed } from "./keep-version.service"
import { getProjectDirHandle } from "./project-registry.service"

let stop: (() => void) | null = null

/** Writes a pending save when the tab is hidden. */
const flushWhenHidden = (): void => {
  if (document.visibilityState === "hidden") flushProjectSave()
}

/**
 * Starts saving the open project, once per tab. Call it before a project is put into the store.
 * @returns A function that stops it.
 */
export function wirePersistence(): () => void {
  if (stop) return stop
  // The store knows nothing about saving: persistence subscribes to it (SRS-ARC-007).
  registerDirHandleResolver(getProjectDirHandle)
  registerDbWatch({
    stamp: stampProjectDb,
    changed: projectDbChanged,
    keepCopy: keepLosingVersion,
    backupFailed: warnBackupFailed
  })
  registerCatalogSync(syncCatalog)
  const unsubscribe = startPersistence(useAppStore)

  // Flush pending project writes when the tab closes (TDD §4.3); init.service asks first when work would be lost.
  window.addEventListener("beforeunload", flushProjectSave)
  // pagehide is the last reliable moment on mobile and in bfcache navigations, where beforeunload may never fire.
  window.addEventListener("pagehide", flushProjectSave)
  document.addEventListener("visibilitychange", flushWhenHidden)

  stop = () => {
    unsubscribe()
    window.removeEventListener("beforeunload", flushProjectSave)
    window.removeEventListener("pagehide", flushProjectSave)
    document.removeEventListener("visibilitychange", flushWhenHidden)
    stop = null
  }
  return stop
}
