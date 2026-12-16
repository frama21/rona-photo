import type { Mask } from "./masks.types"

/** A base mask (owns the adjustments) plus the components combined into it. */
export interface MaskGroup {
  base: Mask
  components: Mask[]
}
