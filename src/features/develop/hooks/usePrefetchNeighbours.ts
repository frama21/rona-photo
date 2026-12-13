import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import { prefetchEditSource, visibleImages } from "@/shared/services/catalog"
import { PREFETCH_DELAY_MS } from "../constants/prefetch.constants"
import { useEditorStore } from "../stores/editor.store"

/**
 * Gets the photos next to the one being edited ready while it is on screen, so paging through the filmstrip opens
 * each one from memory: the next photo first, then the previous, one at a time. Waits for the open photo to settle, and
 * does at most two photos per open (see `prefetchEditSource`: it reads the cache, and on a device that is not
 * constrained decodes a missing one in the background, ADR-0050).
 */
export function usePrefetchNeighbours(): void {
  const editingId = useEditorStore(s => s.editingImageId)
  useEffect(() => {
    if (!editingId) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      const c = useAppStore.getState().catalog
      const list = visibleImages(c.images, c.filter, c.sort, c.collections, c.smartCollections)
      const at = list.findIndex(image => image.id === editingId)
      if (at < 0) return
      void (async () => {
        for (const next of [list[at + 1], list[at - 1]])
          if (next && !abort.signal.aborted) await prefetchEditSource(next, abort.signal)
      })()
    }, PREFETCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      abort.abort() // moved on: neighbours of the old photo are not needed any more
    }
  }, [editingId])
}
