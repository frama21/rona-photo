import type { CurveChannel } from "@/shared/entities/edit-settings"

/** Ring and selected-dot colour of each channel's mode button, inline and in the phone Curve bar (DS GraphEditor `cs-tone-ch`). */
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
