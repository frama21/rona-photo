import { deepClone } from "@/core/helpers"
import type { EditState, Look, Stamp } from "@/core/edit/types"

/**
 * A named copy of the photo's state.
 * @param record - The photo.
 * @param name - The user's name for it.
 * @param stamp - The snapshot's id and time.
 * @param look - The state to keep; the record's own by default.
 * @returns The new snapshot list.
 */
export function addSnapshot(
  record: EditState,
  name: string,
  stamp: Stamp,
  look: Look = record
): Pick<EditState, "snapshots"> {
  const snapshot = {
    id: stamp.id,
    name,
    createdAt: stamp.at,
    settings: deepClone(look.editSettings),
    masks: deepClone(look.masks)
  }
  return { snapshots: [...record.snapshots, snapshot] }
}

/**
 * The photo without one of its snapshots.
 * @param record - The photo.
 * @param id - The snapshot.
 * @returns The new snapshot list.
 */
export function removeSnapshot(record: EditState, id: string): Pick<EditState, "snapshots"> {
  return { snapshots: record.snapshots.filter(s => s.id !== id) }
}
