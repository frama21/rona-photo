import { DRAFT_MIN_LONG_EDGE, DRAFT_SCALE, DRAFT_SKIP_LONG_EDGE } from "@/core/render/constants"

/**
 * The canvas size of a draft frame (shown while a control is dragged): half the full size, never below 960 px on the
 * long edge, and unchanged when the full long edge is 1280 px or less.
 * @param dims - The full output size.
 * @returns The draft size, whole pixels of at least 1.
 */
export function draftDimensions(dims: { width: number; height: number }): { width: number; height: number } {
  const long = Math.max(dims.width, dims.height)
  if (long <= DRAFT_SKIP_LONG_EDGE) return { width: dims.width, height: dims.height }
  const scale = Math.max(DRAFT_SCALE, DRAFT_MIN_LONG_EDGE / long)
  return {
    width: Math.max(1, Math.round(dims.width * scale)),
    height: Math.max(1, Math.round(dims.height * scale))
  }
}
