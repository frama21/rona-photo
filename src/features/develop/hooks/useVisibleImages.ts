/**
 * The photos the filmstrip shows (filter, sort, collections applied), with a stable identity while a slider is dragged
 * (SRS-NFR-003, REQ-PRF-003): every tick rewrites the edited photo's catalog record (`writeBack`), which used to re-render
 * the whole strip per tick. The list is kept when it has the same photos in the same order and each differs at most in the
 * edit fields, which the strip does not show.
 */

import { useRef } from "react"
import { useAppStore } from "@/app/stores"
import { visibleImages } from "@/shared/services/catalog"
import type { ImageRecord } from "@/shared/entities/image-record"
import { sameIgnoringEdits } from "../helpers/use-editing-image.helpers"

/**
 * The visible photos, re-rendering only when the list or a photo's displayed data changes.
 * @returns The visible records.
 */
export function useVisibleImages(): ImageRecord[] {
  const last = useRef<ImageRecord[]>([])
  return useAppStore(s => {
    const next = visibleImages(
      s.catalog.images,
      s.catalog.filter,
      s.catalog.sort,
      s.catalog.collections,
      s.catalog.smartCollections
    )
    const prev = last.current
    // ponytail: the ref is written during the selector; harmless because it only ever holds an equivalent list.
    if (
      prev.length === next.length &&
      next.every((r, i) => r === prev[i] || (sameIgnoringEdits(prev[i], r) && prev[i].id === r.id))
    ) {
      return prev
    }
    last.current = next
    return next
  })
}
