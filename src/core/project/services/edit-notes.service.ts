/** What the saver's edit journal covers: every finished edit is noted once, before the save that would hold it. */
import { journalEdit } from "@/core/storage/services"
import { diffEdits } from "../helpers"
import type { ProjectState } from "../types"

/**
 * Creates the notes of one tab.
 * @returns The notes.
 */
export function createEditNotes() {
  /** The state the edit journal covers so far. */
  let noted: ProjectState | null = null

  return {
    /**
     * Takes a state as covered: it brings no edit.
     * @param c - The project now.
     */
    cover(c: ProjectState): void {
      noted = c
    },

    /**
     * Notes the edits finished since the last call in the journal.
     * @param c - The project now.
     * @param drags - Also note a slider that is still being dragged.
     */
    note(c: ProjectState, drags = false): void {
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
  }
}
