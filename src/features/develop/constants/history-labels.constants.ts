import type { MessageKey } from "@/shared/i18n/index"

/** English words that open a history label ("Reset Tint", "Mask Clarity +10") → their translations. */
export const HISTORY_QUALIFIERS: Record<string, MessageKey> = {
  Reset: "common.reset",
  Mask: "develop.history-label.mask",
  Vignette: "develop.effects-panel.vignette",
  Grain: "develop.effects-panel.grain",
  Sharpen: "develop.detail-panel.sharpening",
  NR: "develop.detail-panel.noise-reduction",
  Curve: "develop.curve.button"
}

/** Whole history phrases the editor writes in English (besides the slider names in `LABELS`) → their translations. */
export const HISTORY_PHRASES: Record<string, MessageKey> = {
  "Auto Enhance": "develop.history-label.auto-enhance",
  "Auto Upright": "develop.history-label.auto-upright",
  "Auto White Balance": "develop.history-label.auto-white-balance",
  "Brush stroke": "develop.history-label.brush-stroke",
  "Clear Retouch Spots": "develop.history-label.clear-retouch-spots",
  "Cleared all masks": "develop.history-label.cleared-masks",
  "Color Grading": "develop.panel.colorgrading",
  Crop: "develop.panel.crop",
  "Delete Retouch Spot": "develop.history-label.delete-retouch-spot",
  "Delete spot": "develop.history-label.delete-retouch-spot",
  "Deleted mask": "develop.history-label.deleted-mask",
  "Guided Upright": "develop.history-label.guided-upright",
  "Remove Chromatic Aberration": "develop.history-label.remove-ca",
  "Reset All": "develop.history-label.reset-all",
  "Upright off": "develop.history-label.upright-off",
  "Flip Horizontal": "develop.crop-panel.flip-horizontal",
  "Flip Vertical": "develop.crop-panel.flip-vertical",
  "Rotate Right": "develop.crop-panel.rotate-right-90",
  "Rotate Left": "develop.crop-panel.rotate-left-90",
  "B&W": "develop.color-panel.b-w",
  "Linear gradient": "masking.masking-panel.linear-gradient",
  "Radial gradient": "masking.masking-panel.radial-gradient",
  Straighten: "develop.history-label.straighten",
  "Removed LUT": "develop.history-label.removed-lut",
  Snapshot: "develop.history-label.snapshot",
  Highlight: "develop.label.highlights",
  Shadow: "develop.label.shadows",
  Density: "masking.mask-card.density",
  Feather: "common.feather",
  Profile: "develop.profile.label",
  Optics: "develop.panel.optics",
  Defringe: "develop.optics-panel.defringe",
  RGB: "develop.curve.rgb",
  Red: "develop.curve.red",
  Green: "develop.curve.green",
  Blue: "develop.curve.blue",
  Parametric: "develop.curve.parametric",
  On: "develop.history-label.on",
  Off: "develop.label.off"
}
