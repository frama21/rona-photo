/** Mask list rules. Each returns a new list, or null when nothing would change. */
import { deepClone } from "@/core/helpers"
import type { Mask } from "@/core/entities/masks"

/**
 * One more mask, up to the limit.
 * @param masks - The photo's masks.
 * @param mask - The mask to add.
 * @param max - The most a photo may have.
 * @returns The new list, or null when the photo is full.
 */
export function addMask(masks: Mask[], mask: Mask, max: number): Mask[] | null {
  return masks.length < max ? [...masks, deepClone(mask)] : null
}

/**
 * Changes fields of one mask.
 * @param masks - The photo's masks.
 * @param id - The mask.
 * @param updates - The new values.
 * @returns The new list, or null when there is no such mask.
 */
export function patchMask(masks: Mask[], id: string, updates: Partial<Mask>): Mask[] | null {
  if (!masks.some(m => m.id === id)) return null
  return masks.map(m => (m.id === id ? ({ ...m, ...updates } as Mask) : m))
}

/**
 * Sets one local adjustment of one mask.
 * @param masks - The photo's masks.
 * @param id - The mask.
 * @param param - The adjustment's name.
 * @param value - Its value.
 * @returns The new list, or null when there is no such mask.
 */
export function setMaskValue(masks: Mask[], id: string, param: string, value: number): Mask[] | null {
  const mask = masks.find(m => m.id === id)
  if (!mask) return null
  return patchMask(masks, id, { adjustments: { ...mask.adjustments, [param]: value } })
}

/**
 * The list without one mask.
 * @param masks - The photo's masks.
 * @param id - The mask.
 * @returns The new list.
 */
export function removeMask(masks: Mask[], id: string): Mask[] {
  return masks.filter(m => m.id !== id)
}
