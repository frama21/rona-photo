/**
 * One-shot animation cue for the Crop panel's Rotate/Flip buttons. The actual
 * edit (geometry.rotate90 / flipH / flipV) commits instantly, so the viewer
 * plays a matching spin/mirror on the canvas to cover what would otherwise be
 * a jump cut. This is a transient UI cue, not app state, so it travels as a
 * DOM event rather than through the store (which would persist it).
 */
export type TransformPulseKind = "rotateLeft" | "rotateRight" | "flipH" | "flipV"
