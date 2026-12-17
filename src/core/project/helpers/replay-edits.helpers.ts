/** The way back from the journal: applying its differences to a database. Only opening a project needs this. */
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection, ProjectDB } from "@/core/entities/project-db"
import type { EditChange, JournalSummary, Replay, Trail } from "../types"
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
 * Reads the journal into the trails of every field and the photos that came and went.
 * @param changes - The journal of one tab, oldest first.
 * @returns What the journal says.
 */
function summarise(changes: EditChange[]): JournalSummary {
  const sum: JournalSummary = {
    fields: new Map(),
    develops: new Map(),
    added: new Map(),
    removed: new Map(),
    parts: new Map()
  }
  for (const c of changes) {
    for (const img of c.added) {
      sum.removed.delete(img.id)
      sum.added.set(img.id, img)
    }
    for (const p of c.photos) {
      const trails = sum.fields.get(p.id) ?? new Map<string, Trail>()
      for (const [k, v] of Object.entries(p.fields)) extend(trails, k, v.was, v.now)
      sum.fields.set(p.id, trails)
      if (p.develop) sum.develops.set(p.id, [...(sum.develops.get(p.id) ?? []), p.develop])
    }
    for (const r of c.removed) {
      sum.added.delete(r.id)
      sum.removed.set(r.id, r.mark)
    }
    for (const [k, v] of Object.entries(c.parts)) extend(sum.parts, k, v.was, v.now)
  }
  return sum
}

/**
 * A replay that changes nothing.
 * @returns The replay.
 */
const emptyReplay = (): Replay => ({
  photos: new Map(),
  added: [],
  removed: new Set(),
  parts: {},
  collections: new Set()
})

/**
 * Adds fields to one photo's part of a replay.
 * @param to - The replay.
 * @param id - The photo's id.
 * @param patch - The fields.
 */
function patchPhoto(to: Replay, id: string, patch: Partial<ImageRecord>): void {
  to.photos.set(id, { ...to.photos.get(id), ...patch })
}

/**
 * Plans the removals of the journal: a photo someone edited after it was removed here is not taken away from them.
 * @param disk - The photos on disk, by id.
 * @param sum - What the journal says.
 * @param apply - The replay to apply (mutated).
 */
function planRemovals(disk: ReadonlyMap<string, ImageRecord>, sum: JournalSummary, apply: Replay): void {
  for (const [id, mark] of sum.removed) {
    const img = disk.get(id)
    if (img && (editMark(img) === mark || sum.develops.get(id)?.some(d => d.mark.now === editMark(img))))
      apply.removed.add(id)
  }
}

/**
 * Plans one photo's fields and Develop edit: what the journal passed through follows it, the rest stays.
 * @param id - The photo's id.
 * @param img - The photo on disk (or the one the journal added).
 * @param sum - What the journal says.
 * @param apply - The replay to apply (mutated).
 * @param lost - What lost against a newer version (mutated).
 */
function planPhoto(id: string, img: ImageRecord, sum: JournalSummary, apply: Replay, lost: Replay): void {
  for (const [k, trail] of sum.fields.get(id)!) {
    const now = JSON.stringify(img[k as keyof ImageRecord])
    if (now !== JSON.stringify(trail.now)) patchPhoto(trail.seen.has(now) ? apply : lost, id, { [k]: trail.now })
  }
  const edits = sum.develops.get(id)
  const last = edits?.at(-1)
  if (!edits || !last || editMark(img) === last.mark.now) return
  const steps = new Map([...img.history, ...edits.flatMap(e => e.added)].map(h => [h.id, h]))
  const behind = edits.some(e => e.mark.was === editMark(img) || e.mark.now === editMark(img))
  patchPhoto(behind ? apply : lost, id, {
    editSettings: last.editSettings,
    masks: last.masks,
    processed: last.processed,
    editedAt: last.editedAt,
    historyIndex: last.historyIndex,
    history: last.steps.flatMap(s => steps.get(s) ?? [])
  })
}

/**
 * Plans the project parts (name, collections, presets, …) the journal changed.
 * @param db - The database as read.
 * @param parts - The trails of the parts.
 * @param apply - The replay to apply (mutated).
 * @param lost - What lost against a newer version (mutated).
 */
function planParts(db: ProjectDB, parts: ReadonlyMap<string, Trail>, apply: Replay, lost: Replay): void {
  for (const [k, trail] of parts) {
    const now = JSON.stringify(db[k as keyof ProjectDB])
    if (now === JSON.stringify(trail.now)) continue
    const to = trail.seen.has(now) ? apply : lost
    to.parts[k] = trail.now
    if (k === "collections")
      for (const list of trail.seen)
        for (const c of JSON.parse(list ?? "[]") as Collection[]) to.collections.add(c.id)
  }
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
  const sum = summarise(changes)
  const apply = emptyReplay()
  const lost = emptyReplay()
  for (const [id, img] of sum.added) if (!disk.has(id)) apply.added.push(img)
  planRemovals(disk, sum, apply)
  for (const id of sum.fields.keys()) {
    const img = disk.get(id) ?? sum.added.get(id)
    if (img && !sum.removed.has(id)) planPhoto(id, img, sum, apply, lost)
  }
  planParts(db, sum.parts, apply, lost)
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
