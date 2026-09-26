import type { ParamMeta } from "@/shared/entities/edit-settings/index"

export const SHARPENING: Array<{ path: string; meta: ParamMeta }> = [
  {
    path: "sharpening.amount",
    meta: { label: "Amount", min: 0, max: 150, step: 1, decimals: 0, defaultValue: 0 }
  },
  {
    path: "sharpening.radius",
    meta: { label: "Radius", min: 0.5, max: 3, step: 0.1, decimals: 1, defaultValue: 1 }
  },
  {
    path: "sharpening.detail",
    meta: { label: "Detail", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 25 }
  },
  {
    path: "sharpening.masking",
    meta: { label: "Masking", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 0 }
  }
]

export const NOISE: Array<{ path: string; meta: ParamMeta }> = [
  {
    path: "noiseReduction.luminance",
    meta: { label: "Luminance", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 0 }
  },
  {
    path: "noiseReduction.luminanceDetail",
    meta: { label: "Lum Detail", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 50 }
  },
  {
    path: "noiseReduction.luminanceContrast",
    meta: { label: "Lum Contrast", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 0 }
  },
  {
    path: "noiseReduction.color",
    meta: { label: "Color", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 0 }
  },
  {
    path: "noiseReduction.colorDetail",
    meta: { label: "Color Detail", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 50 }
  }
]
