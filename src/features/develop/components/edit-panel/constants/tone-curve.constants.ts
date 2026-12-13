import type { CurveChannel } from "@/shared/entities/edit-settings"
import type { MessageKey } from "@/shared/i18n"
import type { CurveMode, ParametricRegion } from "../types/tone-curve.types"

/** The Curve editor's modes, in the order the chips show them (DS GraphEditor, "Kurva nada RONA"). */
export const CURVE_MODES: readonly CurveMode[] = ["rgb", "red", "green", "blue", "parametric"]

/** The SVG's side in user units; the graph is drawn square and scaled to the panel. */
export const GRAPH_SIZE = 256

/** Pointer distance (CSS px) that grabs an existing point instead of adding one: half the 44 px touch target. */
export const POINT_HIT_PX = 22

/** Two presses on the same point within this many ms remove it. */
export const DOUBLE_PRESS_MS = 350

/** Arrow-key step on a point, and with Shift. */
export const POINT_STEP = 0.01
export const POINT_STEP_LARGE = 0.05

/** A full-height vertical drag in the parametric graph moves a region this many slider steps. */
export const PARAMETRIC_DRAG_RANGE = 200

/** The parametric regions, left (dark) to right (bright) as the graph draws them. */
export const PARAMETRIC_REGION_ORDER: readonly ParametricRegion[] = ["shadows", "darks", "lights", "highlights"]

/** The parametric region edges (one track, three handles): field, English label (translated through LABELS), default. */
export const PARAMETRIC_SPLITS = [
  { field: "shadowSplit", name: "Shadow split", defaultValue: 25 },
  { field: "midtoneSplit", name: "Midtone split", defaultValue: 50 },
  { field: "highlightSplit", name: "Highlight split", defaultValue: 75 }
] as const

/** Line colour per channel: the channel's own colour, the neutral foreground for RGB (DS GraphEditor). */
export const CURVE_LINE_CLASS: Record<CurveChannel, string> = {
  rgb: "stroke-foreground",
  red: "stroke-label-red",
  green: "stroke-label-green",
  blue: "stroke-label-blue"
}

/** English mode names for history ("Curve Red", "Reset Curve Parametric"), translated when shown. */
export const CURVE_MODE_HISTORY: Record<CurveMode, string> = {
  rgb: "RGB",
  red: "Red",
  green: "Green",
  blue: "Blue",
  parametric: "Parametric"
}

/** The chip label of each mode. */
export const CURVE_MODE_KEY = {
  rgb: "develop.curve.rgb",
  red: "develop.curve.red",
  green: "develop.curve.green",
  blue: "develop.curve.blue",
  parametric: "develop.curve.parametric"
} as const satisfies Record<CurveMode, MessageKey>

/** English region names for history ("Curve Lights +20"), translated when shown. */
export const PARAMETRIC_REGION_LABEL: Record<ParametricRegion, string> = {
  shadows: "Shadows",
  darks: "Darks",
  lights: "Lights",
  highlights: "Highlights"
}

/** The parametric fields a mode reset puts back. */
export const PARAMETRIC_FIELDS = [
  "shadows",
  "darks",
  "lights",
  "highlights",
  "shadowSplit",
  "midtoneSplit",
  "highlightSplit"
] as const

/** Ring and selected-dot colour of each channel button in the phone Curve bar (DS GraphEditor `cs-tone-ch`). */
export const CURVE_RING_CLASS: Record<CurveChannel, string> = {
  rgb: "border-foreground",
  red: "border-label-red",
  green: "border-label-green",
  blue: "border-label-blue"
}
export const CURVE_DOT_CLASS: Record<CurveChannel, string> = {
  rgb: "bg-foreground",
  red: "bg-label-red",
  green: "bg-label-green",
  blue: "bg-label-blue"
}

/** Phone Curve mode: room kept under the graph over the photo for the readout, and with Parametric the edge track. */
export const CURVE_PHOTO_BELOW = 24
export const CURVE_PHOTO_BELOW_PARAMETRIC = 64
