/**
 * Debounced project persistence (TDD §6.3, SRS-ARC-007): the one writer of the open project's database. The host tells
 * it what changed; "saved" only when the newest state is written, another version on disk is never overwritten, and
 * every finished edit is journaled first. Selection, filters, view state and every transient field never reach disk.
 */
import { buildProjectDB } from "@/core/entities/project-db"
import { withProjectLock } from "@/core/storage/helpers"
import { journalEdit, journalMark, settleJournal, storage } from "@/core/storage/services"
import { diffEdits, persistedProjectChanged } from "../helpers"
import type { CatalogMirror, DbWatch, ProjectState, SaverHost } from "../types"

/**
 * Creates the saver of one tab.
 * @param host - Holds the open project and shows how saving goes.
 * @returns The saver.
 */
export function createProjectSaver(host: SaverHost) {
  let pending: ReturnType<typeof setTimeout> | null = null
  /** The write in flight (and every write queued behind it). */
  let writing: Promise<void> = Promise.resolve()
  /** Writes queued or in flight. */
  let queued = 0
  /** The open project's last write failed. */
  let failed = false
  /** Resolves a directory-mode project's folder handle (registered by the catalog). */
  let dirHandleResolver: ((projectId: string) => FileSystemDirectoryHandle | null) | null = null
  /** Tells this tab's writes from everyone else's (registered by the catalog). */
  let watch: DbWatch | null = null
  /** Mirrors the shared data into the catalog after a folder save. */
  let catalogSync: CatalogMirror | null = null
  /**
   * The project whose "changed outside RONA" banner is up: nothing of it is written, the other version must not be lost
   * silently.
   */
  let heldProject: string | null = null
  /** The state the edit journal covers so far. */
  let noted: ProjectState | null = null
  /** True while a project is put into the host: what it brings is not an edit. */
  let loading = false

  /**
   * Whether the open project has changes that are not on disk yet: waiting, being written, refused or failed.
   * @returns True when loading another version would drop something.
   */
  const hasUnsavedChanges = (): boolean => pending !== null || queued > 0 || failed || heldProject !== null

  /**
   * Notes the edits finished since the last call in the journal.
   * @param c - The project now.
   * @param drags - Also note a slider that is still being dragged.
   */
  const noteEdits = (c: ProjectState, drags = false): void => {
    if (noted && noted.projectId === c.projectId && c.projectId && !c.readOnly) {
      const { change, dragged } = diffEdits(noted, c, drags)
      if (change) journalEdit(c.projectId, change)
      if (dragged.size > 0) {
        noted = { ...c, images: c.images.map(i => dragged.get(i.id) ?? i) }
        return
      }
    }
    noted = c
  }

  /** Drops the save that waits for its debounce. */
  const cancelPending = (): void => {
    if (pending) clearTimeout(pending)
    pending = null
  }

  /**
   * The folder a project's database lives in.
   * @param id - The project.
   * @param mode - Its mode.
   * @returns The folder, or null for browser storage (or when it is unreachable).
   */
  const folderOf = (id: string, mode: string): FileSystemDirectoryHandle | null =>
    mode === "directory" ? (dirHandleResolver?.(id) ?? null) : null

  /**
   * Builds and writes the project database (see `persistNow`).
   * @param state - The project to save.
   * @param mark - The journal mark of that state.
   * @returns True when the database is on disk.
   */
  const writeNow = async (state: ProjectState, mark: number): Promise<boolean> => {
    if (!host.current()) return false
    const db = buildProjectDB(state, new Date().toISOString())
    if (!db || state.readOnly || heldProject === db.id) return false // newer-schema projects are never written
    /**
     * Whether the project being written is still the open one.
     * @returns True when it is.
     */
    const isOpen = () => host.current()?.projectId === db.id

    // Directory-mode writes into the project folder. If the folder is unreachable
    // (permission denied / drive removed), the project is read-only — do NOT fall
    // back to OPFS, which would let stale edits diverge from the folder copy.
    const handle = folderOf(db.id, db.settings.mode)
    if (db.settings.mode === "directory" && !handle) {
      failed = isOpen()
      host.setSaveStatus("error")
      return false
    }

    host.setSaveStatus("saving")
    try {
      const written = await withProjectLock(db.id, async () => {
        // Another tab, app or tool wrote it since: saving now would drop that version.
        if (await watch?.changed(db.id, handle)) return null
        const result = await storage.writeProjectDB(db.id, db, handle)
        await watch?.stamp(db.id, handle) // our own write is not an outside change
        return result
      })
      if (!written) {
        if (isOpen()) {
          heldProject = db.id
          host.setExternalChange(true)
        } else if (await watch?.keepCopy(db, handle)) await settleJournal(db.id, mark)
        return false
      }
      if (isOpen()) failed = false
      void settleJournal(db.id, mark)
      if (written.backedUp === false) watch?.backupFailed()
      // An OPFS project keeps its catalog in its OPFS folder.
      const catalogDir = handle ?? (db.settings.mode === "opfs" ? await storage.opfsProjectDir(db.id) : null)
      if (catalogDir) await catalogSync?.(catalogDir, state.images, state.collections, db.id)
      return true
    } catch (err) {
      console.error("Project DB save failed:", err)
      failed = isOpen()
      host.setSaveStatus("error")
      return false
    }
  }

  /**
   * Writes the project database now: into the bound folder in directory mode, otherwise into OPFS. Read-only and
   * newer-schema projects are never written.
   * @param state - The project to save; defaults to the open one.
   * @returns Resolves when this write (and every write queued before it) has finished.
   */
  const persistNow = (state: ProjectState | null = host.current()): Promise<void> => {
    if (!state) return writing
    noteEdits(state, true) // so the journal knows every state that reaches the disk
    const mark = journalMark()
    queued += 1
    // One write at a time, in order: back-to-back import batches must not interleave their atomic writes.
    writing = writing
      .then(() => writeNow(state, mark))
      .catch(() => false)
      .then(saved => {
        queued -= 1
        // "Saved" only when nothing newer waits: an edit made during the write is not on disk yet.
        if (saved && !hasUnsavedChanges()) host.setSaveStatus("saved")
      })
    return writing
  }

  /**
   * Schedules a debounced project save (longer for large catalogs) and marks the save status as saving.
   * @param immediate - Save right away instead of debouncing.
   */
  const schedule = (immediate = false): void => {
    const now = host.current()
    if (!now || now.readOnly) return
    cancelPending()
    if (immediate) {
      void persistNow()
      return
    }
    host.setSaveStatus("saving")
    // Large catalogs serialize more data per save — stretch the debounce so
    // rapid slider work doesn't spend main-thread time on JSON (Phase 4 scale)
    const imageCount = now.images.length
    let delay = host.debounceMs
    if (imageCount > 5000) delay = host.debounceMs * 3
    else if (imageCount > 2000) delay = host.debounceMs * 2
    pending = setTimeout(() => {
      pending = null
      void persistNow()
    }, delay)
  }

  /**
   * Closing or switching projects: what is not saved yet is written from the OLD project's own snapshot, now. A version
   * that was waiting for the user's choice goes into a copy instead: the other one is on disk.
   * @param prev - The project as it was left.
   */
  const leave = (prev: ProjectState): void => {
    const id = prev.projectId
    if (!id) return
    failed = false
    if (heldProject === id) {
      cancelPending()
      heldProject = null
      host.setExternalChange(false)
      noteEdits(prev, true)
      const db = buildProjectDB(prev, new Date().toISOString())
      const mark = journalMark()
      if (db && watch)
        void watch
          .keepCopy(db, folderOf(id, db.settings.mode))
          .then(kept => void (kept && settleJournal(id, mark)))
    } else if (pending) {
      cancelPending()
      void persistNow(prev)
    }
  }

  return {
    hasUnsavedChanges,
    schedule,

    /**
     * Takes the open project as already journaled: only what changes from here on is an edit.
     * @param now - The project now.
     */
    start(now: ProjectState): void {
      noted = now
    },

    /**
     * Reports a change of the open project: it is journaled and a save is scheduled when a persisted part changed.
     * @param now - The project after the change.
     * @param prev - The project before it.
     */
    changed(now: ProjectState, prev: ProjectState): void {
      if (prev.projectId !== now.projectId) {
        leave(prev)
        noted = now
      } else if (loading) {
        if (now === prev) return
        cancelPending()
        failed = false
        noted = now
      } else if (persistedProjectChanged(now, prev)) {
        noteEdits(now)
        // Photos just added (an import batch) are saved at once: waiting out the debounce lost them when the tab was
        // reloaded right after the import, since a write started during unload is not guaranteed to finish.
        schedule(now.images.length > prev.images.length)
      }
    },

    /**
     * Puts a project into the host without taking its contents for an edit. A save still waiting for the version it
     * replaces is dropped.
     * @param load - Sets the project.
     */
    loadWithoutSaving(load: () => void): void {
      loading = true
      try {
        load()
      } finally {
        loading = false
      }
    },

    /**
     * Stops or resumes saving the open project (the external-change banner holds it until the user chooses).
     * @param held - True to hold every write.
     */
    hold(held: boolean): void {
      heldProject = held ? (host.current()?.projectId ?? null) : null
    },

    /**
     * Waits for the writes this tab has started.
     * @returns Resolves when the last of them ended.
     */
    whenSaved: (): Promise<void> => writing,

    /** Writes a pending save now (called on beforeunload / project close). */
    flush(): void {
      if (pending) {
        cancelPending()
        void persistNow()
      }
    },

    /**
     * Sets the database watch.
     * @param w - The watch.
     */
    registerDbWatch(w: DbWatch): void {
      watch = w
    },

    /**
     * Sets the mirror into the shared catalog.
     * @param fn - Writes the shared data of the open project into the catalog; it never throws.
     */
    registerCatalogSync(fn: CatalogMirror): void {
      catalogSync = fn
    },

    /**
     * Sets how the folder of a directory-mode project is found.
     * @param fn - Maps a project id to its bound folder handle, or null when it is not reachable.
     */
    registerDirHandleResolver(fn: (projectId: string) => FileSystemDirectoryHandle | null): void {
      dirHandleResolver = fn
    }
  }
}
