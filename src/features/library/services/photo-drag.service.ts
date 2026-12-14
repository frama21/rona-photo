/** Photo being dragged for in-collection reorder — module-scoped so a target cell reads it without prop threading. */
let draggedPhotoId: string | null = null

/**
 * The photo being dragged, if any.
 * @returns Its id, or null.
 */
export function getDraggedPhoto(): string | null {
  return draggedPhotoId
}

/**
 * Starts or ends a drag.
 * @param id - The dragged photo, or null when the drag ends.
 */
export function setDraggedPhoto(id: string | null): void {
  draggedPhotoId = id
}
