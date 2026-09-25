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

/** Fields `writeBack` rewrites on every edit. */
const EDIT_FIELDS: ReadonlySet<string> = new Set(["editSettings", "masks", "editedAt", "processed"])

/**
 * True when `a` and `b` differ at most in the edit fields.
 * @param a - One record.
 * @param b - The other record.
 * @returns True when only edit fields differ.
 */
export function sameIgnoringEdits(a: ImageRecord, b: ImageRecord): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) {
    if (EDIT_FIELDS.has(k)) continue
    if ((a as unknown as Record<string, unknown>)[k] !== (b as unknown as Record<string, unknown>)[k]) return false
  }
  return true
}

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
