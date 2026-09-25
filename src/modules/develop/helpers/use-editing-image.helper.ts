import type { ImageRecord } from "@/shared/entities/image-record/index"
import { EDIT_FIELDS } from "@/modules/develop/constants/use-editing-image.constant"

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
