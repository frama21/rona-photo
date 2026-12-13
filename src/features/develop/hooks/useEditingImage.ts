/**
 * The photo open in Develop, with a stable identity while it is being edited (SRS-NFR-003, REQ-PRF-003).
 * Every slider tick writes the new settings back into the catalog record (`writeBack`), which gives the record a new
 * object identity; selecting it plainly re-rendered the whole Develop tree once per tick. Nothing in that tree reads
 * the edit fields from the record — the live values come from `editor.*` — so they are ignored when comparing.
 */

import { useRef } from "react"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useEditorStore } from "../stores/editor.store"
import { sameIgnoringEdits } from "@/features/develop/helpers/use-editing-image.helpers"

/**
 * The photo being edited, without re-rendering on every edit (the record is replaced on each change).
 * @returns The record, or null.
 */
export function useEditingImage(): ImageRecord | null {
  const last = useRef<ImageRecord | null>(null)
  const editingId = useEditorStore(s => s.editingImageId)
  return useAppStore(s => {
    const next = s.catalog.images.find(i => i.id === editingId) ?? null
    // ponytail: the ref is written during the selector; harmless because it only ever holds an equivalent record.
    if (last.current && next && sameIgnoringEdits(last.current, next)) return last.current
    last.current = next
    return next
  })
}
