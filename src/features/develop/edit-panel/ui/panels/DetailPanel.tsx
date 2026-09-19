import type { ParamMeta } from "@engine/domain/edit-settings"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { GroupHeading, PanelActions, PanelCaption } from "./PanelChrome"

const SHARPENING: Array<{ path: string; meta: ParamMeta }> = [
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

const NOISE: Array<{ path: string; meta: ParamMeta }> = [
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

export function DetailPanel(props: { compact?: boolean }): React.JSX.Element {
  const { compact } = props

  return (
    <div>
      <PanelActions panel="detail" />
      <GroupHeading>Sharpening</GroupHeading>
      {SHARPENING.map(({ path, meta }) => (
        <AdjustmentSlider
          key={path}
          label={meta.label}
          historyLabel={`Sharpen ${meta.label}`}
          path={path}
          meta={meta}
          compact={compact}
        />
      ))}
      <GroupHeading>Noise Reduction</GroupHeading>
      {NOISE.map(({ path, meta }) => (
        <AdjustmentSlider
          key={path}
          label={meta.label}
          historyLabel={`NR ${meta.label}`}
          path={path}
          meta={meta}
          compact={compact}
        />
      ))}
      {/* The AI Denoise / Super-Resolution controls moved to the Enhancement
          dialog — they now bake into a .DNG rather than run at export. */}
      <PanelCaption>AI Denoise &amp; Super-Resolution are in the right-click ▸ Enhancement menu.</PanelCaption>
    </div>
  )
}
