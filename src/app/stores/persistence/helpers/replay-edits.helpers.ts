/** The way back from the journal: applying its differences to a database. Only opening a project needs this. */
import type { ImageRecord } from "@/shared/entities/image-record"
import type { Collection, ProjectDB } from "@/shared/entities/project-db"
import type { DevelopChange, EditChange, Replay, Trail } from "../types"
import { editMark } from "./edit-change.helpers"

/**
 * Adds one change to a trail.
 * @param trails - The trails by field.
 * @param key - The field.
 * @param was - The value before.
 * @param now - The value after.
 */
function extend(trails: Map<string, Trail>, key: string, was: unknown, now: unknown): void {
  const trail = trails.get(key) ?? { seen: new Set([JSON.stringify(was)]), now }
  trail.seen.add(JSON.stringify(now))
  trail.now = now
  trails.set(key, trail)
}

/**
 * Compares a journal with the database on disk. A value on disk that the journal passed through is behind it and
 * follows it; any other value was written by someone else since, and stays.
 * @param db - The database as read.
 * @param changes - The journal of one tab, oldest first.
 * @returns What to apply, and what lost against a newer version (null when nothing did).
 */
export function planReplay(db: ProjectDB, changes: EditChange[]): { apply: Replay; lost: Replay | null } {
  const disk = new Map(db.images.map(i => [i.id, i]))
  const fields = new Map<string, Map<string, Trail>>()
  const develops = new Map<string, DevelopChange[]>()
  const added = new Map<string, ImageRecord>()
  const removed = new Map<string, string>()
  const parts = new Map<string, Trail>()
  for (const c of changes) {
    for (const img of c.added) {
      removed.delete(img.id)
      added.set(img.id, img)
    }
    for (const p of c.photos) {
      const trails = fields.get(p.id) ?? new Map<string, Trail>()
      for (const [k, v] of Object.entries(p.fields)) extend(trails, k, v.was, v.now)
      fields.set(p.id, trails)
      if (p.develop) develops.set(p.id, [...(develops.get(p.id) ?? []), p.develop])
    }
    for (const r of c.removed) {
      added.delete(r.id)
      removed.set(r.id, r.mark)
    }
    for (const [k, v] of Object.entries(c.parts)) extend(parts, k, v.was, v.now)
  }

  /**
   * A replay that changes nothing.
   * @returns The replay.
   */
  const empty = (): Replay => ({
    photos: new Map(),
    added: [],
    removed: new Set(),
    parts: {},
    collections: new Set()
  })
  const apply = empty()
  const lost = empty()
  for (const [id, img] of added) if (!disk.has(id)) apply.added.push(img)
  for (const [id, mark] of removed) {
    const img = disk.get(id)
    // A photo someone edited after it was removed here is not taken away from them.
    if (img && (editMark(img) === mark || develops.get(id)?.some(d => d.mark.now === editMark(img))))
      apply.removed.add(id)
  }
  for (const [id, trails] of fields) {
    const img = disk.get(id) ?? added.get(id)
    if (!img || removed.has(id)) continue
    /**
     * Adds fields to this photo's part of a replay.
     * @param to - The replay.
     * @param patch - The fields.
     * @returns Nothing.
     */
    const set = (to: Replay, patch: Partial<ImageRecord>): void =>
      void to.photos.set(id, { ...to.photos.get(id), ...patch })
    for (const [k, trail] of trails) {
      const now = JSON.stringify(img[k as keyof ImageRecord])
      if (now !== JSON.stringify(trail.now)) set(trail.seen.has(now) ? apply : lost, { [k]: trail.now })
    }
    const edits = develops.get(id)
    const last = edits?.at(-1)
    if (!edits || !last || editMark(img) === last.mark.now) continue
    const steps = new Map([...img.history, ...edits.flatMap(e => e.added)].map(h => [h.id, h]))
    const behind = edits.some(e => e.mark.was === editMark(img) || e.mark.now === editMark(img))
    set(behind ? apply : lost, {
      editSettings: last.editSettings,
      masks: last.masks,
      processed: last.processed,
      editedAt: last.editedAt,
      historyIndex: last.historyIndex,
      history: last.steps.flatMap(s => steps.get(s) ?? [])
    })
  }
  for (const [k, trail] of parts) {
    const now = JSON.stringify(db[k as keyof ProjectDB])
    if (now === JSON.stringify(trail.now)) continue
    const to = trail.seen.has(now) ? apply : lost
    to.parts[k] = trail.now
    if (k === "collections")
      for (const list of trail.seen)
        for (const c of JSON.parse(list ?? "[]") as Collection[]) to.collections.add(c.id)
  }
  return { apply, lost: isEmpty(lost) ? null : lost }
}

/**
 * Whether a replay changes nothing.
 * @param r - The replay.
 * @returns True when there is nothing to apply.
 */
export const isEmpty = (r: Replay): boolean =>
  r.photos.size + r.added.length + r.removed.size + Object.keys(r.parts).length === 0

/**
 * Applies a replay to a database.
 * @param db - The database (mutated).
 * @param r - The replay.
 */
export function applyReplay(db: ProjectDB, r: Replay): void {
  // ponytail: a mark another app put in the shared catalog between this tab's death and now gives way to the journal;
  // compare the catalog entry's time if that ever matters.
  const fresh = db.collections.filter(c => !r.collections.has(c.id))
  const had = new Set((r.parts.collections as Collection[] | undefined)?.map(c => c.id))
  Object.assign(db, r.parts)
  if (r.parts.collections) db.collections = [...db.collections, ...fresh.filter(c => !had.has(c.id))]
  db.images = [...db.images, ...r.added]
    .filter(i => !r.removed.has(i.id))
    .map(i => (r.photos.has(i.id) ? { ...i, ...r.photos.get(i.id) } : i))
}
