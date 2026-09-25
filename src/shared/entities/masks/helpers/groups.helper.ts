import type { CombineMode, Mask } from "../types/masks.types"

/** A base mask (owns the adjustments) plus the components combined into it. */
export interface MaskGroup {
  base: Mask
  components: Mask[]
}

/**
 * How a mask combines with the previous ones; masks saved before combining existed are `new`.
 * @param mask - The mask.
 * @returns The combine mode.
 */
export function combineModeOf(mask: Mask): CombineMode {
  return mask.combineMode ?? "new"
}

/**
 * Splits a flat mask list into groups. A "new" mask (or the first mask, or any
 * mask when no group is open yet) starts a group and owns its adjustments; every
 * following non-"new" mask joins the current group as a coverage-only component.
 * Order is preserved so the ping-pong render stays deterministic.
 * @param masks - The photo's masks, in order.
 * @returns The mask groups.
 */
export function groupMasks(masks: Mask[]): MaskGroup[] {
  const groups: MaskGroup[] = []
  for (const mask of masks) {
    if (groups.length === 0 || combineModeOf(mask) === "new") {
      groups.push({ base: mask, components: [] })
    } else {
      groups[groups.length - 1].components.push(mask)
    }
  }
  return groups
}
