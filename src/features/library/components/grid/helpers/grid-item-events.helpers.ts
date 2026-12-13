import type React from "react"
import { useAppStore } from "@/app/stores"
import type { ThumbSizeSetting } from "@/app/stores/index"
import { moveDirectionForKey } from "../../../helpers/reorder.helpers"
import { movePhotoInCollection } from "../../../helpers/move-actions.helpers"
import { useLibraryUiStore } from "../../../stores/library-ui.store"
import { getDraggedPhoto, setDraggedPhoto } from "../../../services/photo-drag.service"

/**
 * The thumbnail variant for a grid size.
 * @param size - The grid thumbnail size.
 * @returns The variant.
 */
export function thumbVariant(size: ThumbSizeSetting): "sm" | "md" | "lg" {
  if (size === "small") return "sm"
  if (size === "large") return "lg"
  return "md"
}

/**
 * Click on a cell: range with Shift, toggle with Cmd/Ctrl or in selection mode, open on mobile, else select.
 * @param e - The mouse event.
 * @param imageId - The cell's photo.
 * @param visibleIds - The visible photo ids, for range selection.
 * @param isDesktop - Whether the desktop layout is active.
 * @param openInDevelop - Opens the photo in Develop.
 */
export function handleCellClick(
  e: React.MouseEvent,
  imageId: string,
  visibleIds: string[],
  isDesktop: boolean,
  openInDevelop: () => void
): void {
  const { catalog } = useAppStore.getState()
  if (e.shiftKey) catalog.rangeSelectTo(imageId, visibleIds)
  else if (e.metaKey || e.ctrlKey) catalog.toggleSelection(imageId)
  else if (useLibraryUiStore.getState().selectionMode) catalog.toggleSelection(imageId)
  else if (!isDesktop) openInDevelop()
  else catalog.selectImage(imageId)
}

/**
 * Keys on a cell: Alt+arrows reorder within a collection, Space toggles selection, Enter selects.
 * @param e - The keyboard event.
 * @param imageId - The cell's photo.
 * @param reorderCollectionId - The collection being reordered, if any.
 */
export function handleCellKeyDown(
  e: React.KeyboardEvent,
  imageId: string,
  reorderCollectionId: string | null | undefined
): void {
  const dir = reorderCollectionId ? moveDirectionForKey(e) : null
  if (reorderCollectionId && dir) {
    e.preventDefault()
    e.stopPropagation()
    movePhotoInCollection(reorderCollectionId, imageId, dir)
    return
  }
  if (e.key === " ") {
    e.preventDefault()
    useAppStore.getState().catalog.toggleSelection(imageId)
    return
  }
  if (e.key === "Enter") {
    useAppStore.getState().catalog.selectImage(imageId)
  }
}

/**
 * Drag-to-reorder handlers for a cell, or none when the grid is not reorderable.
 * @param reorderCollectionId - The collection being reordered, if any.
 * @param imageId - The cell's photo.
 * @param setIsDragging - Marks the cell as being dragged.
 * @returns The drag handlers to spread onto the cell.
 */
export function reorderDragHandlers(
  reorderCollectionId: string | null | undefined,
  imageId: string,
  setIsDragging: (dragging: boolean) => void
): Pick<React.HTMLAttributes<HTMLElement>, "onDragStart" | "onDragEnd" | "onDragOver" | "onDrop"> {
  if (!reorderCollectionId) return {}
  return {
    onDragStart: () => {
      setDraggedPhoto(imageId)
      setIsDragging(true)
    },
    onDragEnd: () => {
      setDraggedPhoto(null)
      setIsDragging(false)
    },
    onDragOver: e => {
      if (getDraggedPhoto() && getDraggedPhoto() !== imageId) e.preventDefault()
    },
    onDrop: e => {
      e.preventDefault()
      const dragged = getDraggedPhoto()
      if (dragged && dragged !== imageId) {
        useAppStore.getState().catalog.reorderInCollection(reorderCollectionId, dragged, imageId)
      }
      setDraggedPhoto(null)
    }
  }
}
