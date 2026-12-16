import type { LinearMask, RadialMask } from "./masks.types"

export type LinearField = "x" | "y" | "angle" | "length"

export type RadialField = "x" | "y" | "rx" | "ry"

export type LinearPoints = Pick<LinearMask, "x0" | "y0" | "x1" | "y1">

export type MaskPatch = Partial<
  Pick<LinearMask, "x0" | "y0" | "x1" | "y1"> & Pick<RadialMask, "cx" | "cy" | "rx" | "ry">
>

export type MaskHandle = "start" | "end" | "center" | "rx" | "ry"
