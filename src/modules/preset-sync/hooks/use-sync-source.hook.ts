import { useAppStore } from "@/app/stores"
import type { SyncSource } from "../types/preset-sync.types"

/**
 * The sync's source (the active photo) and targets (the other selected photos).
 * @returns The active id, its record, and the target ids.
 */
export function useSyncSource(): SyncSource {
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const selectedImageIds = useAppStore(s => s.catalog.selectedImageIds)
  const images = useAppStore(s => s.catalog.images)
  return {
    activeImageId,
    source: images.find(i => i.id === activeImageId) ?? null,
    targetIds: selectedImageIds.filter(id => id !== activeImageId)
  }
}
