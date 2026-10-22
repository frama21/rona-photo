import type { CatalogState } from "../types/removal.types"
import type { RemovalSnapshot } from "../types/stores.types"

/**
 * Remembers what "Remove from catalog" is about to drop, so it can be put back exactly: the records with their position
 * in the library, their place in each collection, and their thumbnail generation. (Records are immutable immer
 * objects, so holding the references is a snapshot.)
 * @param catalog - The catalog state before the removal.
 * @param ids - The photos about to be removed.
 * @returns The snapshot.
 */
export function captureRemoval(catalog: CatalogState, ids: readonly string[]): RemovalSnapshot {
  const idSet = new Set(ids)
  return {
    projectId: catalog.projectId,
    images: catalog.images.flatMap((record, index) => (idSet.has(record.id) ? [{ record, index }] : [])),
    memberships: catalog.collections.flatMap(c => {
      const items = c.imageIds.flatMap((id, index) => (idSet.has(id) ? [{ id, index }] : []))
      return items.length > 0 ? [{ collectionId: c.id, ids: items }] : []
    }),
    thumbSigs: Object.fromEntries(ids.filter(id => id in catalog.thumbSigs).map(id => [id, catalog.thumbSigs[id]]))
  }
}

/**
 * Puts a removal back into a catalog draft: each photo at its old position (same id, so its stored thumbnails and
 * edits are found again), its collection memberships and thumbnail generation. A photo is skipped when a record with the
 * same id or file path exists again (it was re-imported meanwhile), a collection is skipped when it is gone, and nothing
 * is restored into a different project.
 * @param draft - The catalog draft to change.
 * @param snapshot - What `captureRemoval` returned.
 * @returns How many photos were restored.
 */
export function restoreRemoval(draft: CatalogState, snapshot: RemovalSnapshot): number {
  if (snapshot.projectId !== draft.projectId) return 0
  const takenIds = new Set(draft.images.map(i => i.id))
  const takenPaths = new Set(draft.images.map(i => i.relativePath))
  const restored = snapshot.images
    .filter(({ record }) => !takenIds.has(record.id) && !takenPaths.has(record.relativePath))
    .sort((a, b) => a.index - b.index)
  // Ascending, so each insert lands where the photo was when nothing else changed.
  for (const { record, index } of restored) draft.images.splice(Math.min(index, draft.images.length), 0, record)
  const restoredIds = new Set(restored.map(r => r.record.id))
  for (const { collectionId, ids } of snapshot.memberships) {
    const collection = draft.collections.find(c => c.id === collectionId)
    if (!collection) continue
    for (const { id, index } of [...ids].sort((a, b) => a.index - b.index)) {
      if (restoredIds.has(id) && !collection.imageIds.includes(id)) {
        collection.imageIds.splice(Math.min(index, collection.imageIds.length), 0, id)
      }
    }
  }
  for (const id of restoredIds) if (id in snapshot.thumbSigs) draft.thumbSigs[id] = snapshot.thumbSigs[id]
  return restored.length
}
