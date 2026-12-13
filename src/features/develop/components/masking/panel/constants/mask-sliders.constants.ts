import type { MaskParamMeta } from "@/features/develop/components/masking/panel/types/mask-sliders.types"

export const MASK_PARAMS: MaskParamMeta[] = [
  {
    key: "exposure",
    name: "Exposure",
    labelKey: "develop.label.exposure",
    min: -5,
    max: 5,
    step: 0.01,
    decimals: 2
  },
  {
    key: "contrast",
    name: "Contrast",
    labelKey: "develop.label.contrast",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  {
    key: "highlights",
    name: "Highlights",
    labelKey: "develop.label.highlights",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  {
    key: "shadows",
    name: "Shadows",
    labelKey: "develop.label.shadows",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  { key: "whites", name: "Whites", labelKey: "develop.label.whites", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "blacks", name: "Blacks", labelKey: "develop.label.blacks", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "temp", name: "Temp", labelKey: "common.temp", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "tint", name: "Tint", labelKey: "common.tint", min: -100, max: 100, step: 1, decimals: 0 },
  {
    key: "saturation",
    name: "Saturation",
    labelKey: "common.saturation",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  { key: "clarity", name: "Clarity", labelKey: "develop.label.clarity", min: -100, max: 100, step: 1, decimals: 0 }
]
