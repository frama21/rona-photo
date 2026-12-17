/** The difference one finished edit made to a project. */
import type { ImageRecord } from "@/core/entities/image-record"
import { DEVELOP, DRAG, PARTS } from "../constants"
import type { EditChange, PhotoChange, ProjectState } from "../types"

/**
 * Tells one edit state of a photo from another without comparing all its settings.
 * @param img - The photo.
 * @returns The mark.
 */
export const editMark = (img: ImageRecord): string =>
  [img.editedAt ?? "", img.historyIndex, img.history?.at(-1)?.id ?? ""].join("|")

/**
 * The names of the fields two versions of a photo differ in.
 * @param was - Before.
 * @param now - After.
 * @returns The field names.
 */
const changedFields = (was: ImageRecord, now: ImageRecord): (keyof ImageRecord)[] =>
  [...new Set([...Object.keys(was), ...Object.keys(now)] as (keyof ImageRecord)[])].filter(k => was[k] !== now[k])

/**
 * What changed in one photo.
 * @param was - Before.
 * @param now - After.
 * @param fields - The fields that differ.
 * @returns The change.
 */
function photoChange(was: ImageRecord, now: ImageRecord, fields: (keyof ImageRecord)[]): PhotoChange {
  const change: PhotoChange = { id: now.id, fields: {} }
  for (const k of fields) if (!DEVELOP.has(k)) change.fields[k] = { was: was[k], now: now[k] }
  if (fields.some(k => DEVELOP.has(k))) {
    const before = new Set(was.history.map(h => h.id))
    change.develop = {
      editSettings: now.editSettings,
      masks: now.masks,
      processed: now.processed,
      editedAt: now.editedAt,
      historyIndex: now.historyIndex,
      mark: { was: editMark(was), now: editMark(now) },
      steps: now.history.map(h => h.id),
      added: now.history.filter(h => !before.has(h.id))
    }
  }
  return change
}

/**
 * The finished edits between two states of the open project.
 * @param was - The state the journal covers so far.
 * @param now - The state now.
 * @param drags - Also note photos whose slider is still being dragged (a save is about to write them).
 * @returns The change, or null when nothing finished; and the photos left out because they are still being dragged.
 */
export function diffEdits(
  was: ProjectState,
  now: ProjectState,
  drags: boolean
): { change: EditChange | null; dragged: Map<string, ImageRecord> } {
  const change: EditChange = { photos: [], added: [], removed: [], parts: {} }
  const dragged = new Map<string, ImageRecord>()
  if (was.images !== now.images) {
    // Photos keep their place in nearly every edit; only adding or removing some needs the lookup by id.
    const aligned = was.images.length === now.images.length
    let byId: Map<string, ImageRecord> | null = null
    /**
     * The photo as it was.
     * @param i - Its place now.
     * @returns The earlier record, if it existed.
     */
    const before = (i: number): ImageRecord | undefined => {
      const at = was.images[i]
      if (aligned && !byId && at.id === now.images[i].id) return at
      byId ??= new Map(was.images.map(x => [x.id, x]))
      return byId.get(now.images[i].id)
    }
    now.images.forEach((img, i) => {
      const old = before(i)
      if (old === img) return
      if (!old) {
        change.added.push(img)
        return
      }
      const fields = changedFields(old, img)
      if (!drags && fields.every(k => DRAG.has(k))) dragged.set(img.id, old)
      else if (fields.length > 0) change.photos.push(photoChange(old, img, fields))
    })
    if (byId || !aligned) {
      const left = new Set(now.images.map(i => i.id))
      change.removed = was.images.filter(i => !left.has(i.id)).map(i => ({ id: i.id, mark: editMark(i) }))
    }
  }
  for (const k of Object.keys(PARTS) as (keyof typeof PARTS)[])
    if (was[k] !== now[k]) change.parts[PARTS[k]] = { was: was[k], now: now[k] }
  const any =
    change.photos.length + change.added.length + change.removed.length + Object.keys(change.parts).length > 0
  return { change: any ? change : null, dragged }
}
