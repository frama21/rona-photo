/**
 * History, undo and batch edits as pure rules (ADR-0058): each takes a record and returns only the fields it changes,
 * for the caller to assign. Nothing here reads a store, a clock or a random source.
 */
import { createDefaultEditSettings, keepPhotoMatch } from "@/core/entities/edit-settings"
import { deepClone } from "@/core/helpers"
import { HISTORY_LIMIT } from "@/core/edit/constants"
import type { EditState, Look, Stamp } from "@/core/edit/types"

/**
 * A new history step: the redo branch is dropped and the oldest steps fall off past the limit.
 * @param record - The photo.
 * @param label - What was done; stored with the project, English by design.
 * @param stamp - The step's id and time.
 * @param look - The state to record; the record's own by default.
 * @returns The new history and its position.
 */
export function commit(
  record: EditState,
  label: string,
  stamp: Stamp,
  look: Look = record
): Pick<EditState, "history" | "historyIndex"> {
  const history = [
    ...record.history.slice(0, record.historyIndex + 1),
    { id: stamp.id, label, at: stamp.at, settings: deepClone(look.editSettings), masks: deepClone(look.masks) }
  ].slice(-HISTORY_LIMIT)
  return { history, historyIndex: history.length - 1 }
}

/**
 * One finished edit: the new settings or masks, the photo marked as edited, and its history step.
 * @param record - The photo.
 * @param change - The settings and/or masks it gets.
 * @param label - What was done.
 * @param stamp - The step's id and time.
 * @returns Every field the edit changes.
 */
export function applyEdit(
  record: EditState,
  change: Partial<Look>,
  label: string,
  stamp: Stamp
): Omit<EditState, "snapshots"> {
  const look = {
    editSettings: change.editSettings ?? record.editSettings,
    masks: change.masks ?? record.masks
  }
  return { ...look, processed: true, editedAt: stamp.at, ...commit(record, label, stamp, look) }
}

/**
 * The untouched photo: default settings and no masks. Its camera look (ADR-0032) is not an edit and stays.
 * @param record - The photo.
 * @returns The settings and masks.
 */
export function resetState(record: Look): Look {
  return { editSettings: keepPhotoMatch(createDefaultEditSettings(), record.editSettings), masks: [] }
}

/**
 * The photo at a step of its history, for undo, redo and jumping; -1 is before the first step.
 * @param record - The photo.
 * @param index - The step.
 * @param at - The edit date it gets.
 * @returns Every field the jump changes, or null when there is no such step.
 */
export function jumpTo(
  record: EditState,
  index: number,
  at: string
): Pick<EditState, "editSettings" | "masks" | "processed" | "editedAt" | "historyIndex"> | null {
  if (index < -1 || index >= record.history.length) return null
  const entry = record.history[index]
  const look = entry
    ? {
        editSettings: keepPhotoMatch(deepClone(entry.settings), record.editSettings),
        masks: deepClone(entry.masks)
      }
    : resetState(record)
  return { ...look, processed: true, editedAt: at, historyIndex: index }
}

/**
 * Undo of a batch edit on one photo. A photo edited again since the batch is the user's newer work and stays.
 * @param record - The photo as it is now.
 * @param before - The photo as it was before the batch.
 * @param batch - The batch's label and edit date.
 * @returns The fields to restore, or null when the photo must be left alone.
 */
export function revertEdit(
  record: EditState,
  before: EditState,
  batch: { label: string; at: string }
): Omit<EditState, "snapshots"> | null {
  if (record.editedAt !== batch.at || record.history[record.historyIndex]?.label !== batch.label) return null
  const { masks, history, historyIndex, processed, editedAt } = before
  const editSettings = keepPhotoMatch({ ...before.editSettings }, record.editSettings)
  return { editSettings, masks, history, historyIndex, processed, editedAt }
}
