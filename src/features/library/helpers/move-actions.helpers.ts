/** Reorder without dragging (SRS-CTL-014): the store call plus the announcement of the new position. */
import { announce } from "@/shared/components/a11y"
import { t } from "@/shared/i18n"
import { useAppStore } from "@/app/stores"
import { moveIds } from "./reorder.helpers"
import type { MoveDirection } from "@/features/library/types/reorder.types"

/**
 * Announces the new position to screen readers.
 * @param name - The item's name.
 * @param position - Its 1-based position.
 * @param total - The number of items.
 */
function say(name: string, position: number, total: number): void {
  announce(t("library.reorder.moved", { name, position, total }))
}

/**
 * Moves a collection or smart collection without dragging, and announces it.
 * @param kind - Collection or smart collection.
 * @param id - Its id.
 * @param direction - Up, down, top or bottom.
 */
export function moveCollection(kind: "collection" | "smart", id: string, direction: MoveDirection): void {
  const { catalog } = useAppStore.getState()
  const list = kind === "collection" ? catalog.collections : catalog.smartCollections
  const moved = moveIds(
    list.map(c => c.id),
    id,
    direction
  )
  if (!moved.changed) return
  if (kind === "collection") catalog.reorderCollections(moved.ids)
  else catalog.reorderSmartCollections(moved.ids)
  say(list.find(c => c.id === id)?.name ?? "", moved.position, list.length)
}

/**
 * Photo order inside a collection (manual sort). `reorderInCollection` takes the slot of another photo.
 * @param collectionId - The collection.
 * @param imageId - The photo to move.
 * @param direction - Up, down, top or bottom.
 */
export function movePhotoInCollection(collectionId: string, imageId: string, direction: MoveDirection): void {
  const { catalog } = useAppStore.getState()
  const collection = catalog.collections.find(c => c.id === collectionId)
  if (!collection) return
  const moved = moveIds(collection.imageIds, imageId, direction)
  if (!moved.changed) return
  catalog.reorderInCollection(collectionId, imageId, collection.imageIds[moved.position - 1])
  const name = catalog.images.find(i => i.id === imageId)?.fileName ?? ""
  say(name, moved.position, collection.imageIds.length)
}
