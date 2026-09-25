/** English labels that come from engine data (slider metadata, crop presets…) → catalogue keys. */
import type { MessageKey, t as Translate } from "@/shared/i18n"

const LABELS: Record<string, MessageKey> = {
  Exposure: "develop.label.exposure",
  Contrast: "develop.label.contrast",
  Highlights: "develop.label.highlights",
  Shadows: "develop.label.shadows",
  Whites: "develop.label.whites",
  Blacks: "develop.label.blacks",
  Tint: "common.tint",
  Vibrance: "common.vibrance",
  Saturation: "common.saturation",
  Clarity: "develop.label.clarity",
  Dehaze: "develop.label.dehaze",
  Amount: "common.amount",
  Radius: "develop.label.radius",
  Detail: "common.detail",
  Masking: "common.masking",
  Luminance: "develop.label.luminance",
  "Lum Detail": "develop.label.lum-detail",
  "Lum Contrast": "develop.label.lum-contrast",
  Color: "common.color",
  "Color Detail": "develop.label.color-detail",
  Distortion: "common.distortion",
  "CA Red": "common.ca-red",
  "CA Blue": "common.ca-blue",
  Vignetting: "common.vignetting",
  "Vignetting Mid": "common.vignetting-mid",
  Hue: "develop.label.hue",
  Midtones: "develop.label.midtones",
  Free: "develop.label.free",
  Original: "develop.label.original",
  Custom: "common.custom",
  "Rule of Thirds": "develop.label.rule-of-thirds",
  Grid: "develop.label.grid",
  Diagonal: "develop.label.diagonal",
  Triangle: "develop.label.triangle",
  "Golden Ratio": "develop.label.golden-ratio",
  "Center Cross": "develop.label.center-cross",
  Temp: "common.temp",
  Edit: "common.edit",
  "Crop & Straighten": "develop.label.crop-straighten",
  Healing: "common.healing",
  Presets: "common.presets",
  Heal: "develop.label.heal",
  Clone: "develop.label.clone",
  "Red Eye": "develop.label.red-eye",
  Off: "develop.label.off",
  Auto: "develop.label.auto",
  Level: "develop.label.level",
  Guided: "develop.label.guided",
  Full: "develop.label.full",
  Range: "develop.label.range",
  Blending: "common.blending",
  Balance: "common.balance",
  Intensity: "common.intensity",
  Angle: "common.angle"
}

/**
 * Translated label for engine-owned English text; text that is not in the table (ratios like "3:2") passes through.
 * @param t - The translate function.
 * @param label - The English label.
 * @returns The translated label.
 */
export function labelOf(t: typeof Translate, label: string): string {
  const key = LABELS[label]
  return key ? t(key) : label
}
