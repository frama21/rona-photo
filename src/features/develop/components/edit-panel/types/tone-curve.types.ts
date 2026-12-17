import type { CurveChannel } from "@/core/entities/edit-settings"

/** What the Curve editor shows: one point-curve channel, or the parametric curve. */
export type CurveMode = CurveChannel | "parametric"

/** The parametric region fields, darkest first. */
export type ParametricRegion = "shadows" | "darks" | "lights" | "highlights"
