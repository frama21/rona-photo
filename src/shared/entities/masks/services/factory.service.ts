import { createDefaultMaskAdjustments } from "@/shared/entities/edit-settings"
import type { BrushMask, LinearMask, Mask, MaskKind, RadialMask } from "../types/masks.types"

let maskCounter = 0

/**
 * A default name for a new mask, numbered after existing masks of the same kind ("Brush 2").
 * @param kind - The mask kind.
 * @param existing - The photo's current masks.
 * @returns The name.
 */
function nextName(kind: MaskKind, existing: Mask[]): string {
  const labels: Record<MaskKind, string> = {
    brush: "Brush",
    linear: "Linear Gradient",
    radial: "Radial Gradient",
    "ai-subject": "Subject (AI)",
    "ai-background": "Background (AI)"
  }
  maskCounter = Math.max(maskCounter, existing.length)
  return `Mask ${existing.length + 1}: ${labels[kind]}`
}

/**
 * A new mask with default geometry and neutral adjustments.
 * @param kind - The mask kind.
 * @param existing - The photo's current masks (for the name).
 * @param id - The new mask's id.
 * @returns The mask.
 */
export function createMask(kind: "brush" | "linear" | "radial", existing: Mask[], id: string): Mask {
  const base = {
    id,
    name: nextName(kind, existing),
    enabled: true,
    invert: false,
    density: 100,
    refineExpand: 0,
    refineSmooth: 0,
    combineMode: "new" as const,
    adjustments: createDefaultMaskAdjustments()
  }
  switch (kind) {
    case "brush":
      return { ...base, kind, strokes: [] } satisfies BrushMask
    case "linear":
      return { ...base, kind, x0: 0.5, y0: 0.15, x1: 0.5, y1: 0.6 } satisfies LinearMask
    case "radial":
      return {
        ...base,
        kind,
        cx: 0.5,
        cy: 0.5,
        rx: 0.3,
        ry: 0.22,
        angle: 0,
        feather: 50
      } satisfies RadialMask
  }
}
