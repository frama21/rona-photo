import { lazy, Suspense } from "react"
import { labelOf } from "../../../../helpers/labels.helper"
import type { ParamMeta } from "@/shared/entities/edit-settings"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, PanelCaption, PanelSections } from "./PanelChrome"
import { useT } from "@/shared/i18n"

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

// Mobile only: the AI tab loads with its first open (the enhancement pipeline is not needed to edit).
const AiEnhanceSection = lazy(() =>
  import("@/modules/develop/components/ai-enhance").then(m => ({ default: m.AiEnhanceSection }))
)

/** `compact` (mobile) shows Sharpening / Noise Reduction as chips instead of stacking them. */
export function DetailPanel({ compact = false }: { compact?: boolean }): React.JSX.Element {
  const t = useT()

  const sections = [
    {
      value: "sharpening",
      label: t("develop.detail-panel.sharpening"),
      content: SHARPENING.map(({ path, meta }) => (
        <AdjustmentSlider
          key={path}
          label={labelOf(t, meta.label)}
          historyLabel={`Sharpen ${meta.label}`}
          path={path}
          meta={meta}
        />
      ))
    },
    {
      value: "noise",
      label: t("develop.detail-panel.noise-reduction"),
      content: NOISE.map(({ path, meta }) => (
        <AdjustmentSlider
          key={path}
          label={labelOf(t, meta.label)}
          historyLabel={`NR ${meta.label}`}
          path={path}
          meta={meta}
        />
      ))
    },
    // Mobile has no right-click Enhancement menu: the AI operations live here instead.
    ...(compact
      ? [
          {
            value: "ai",
            label: t("ai.enhance-panel.tab"),
            content: (
              <Suspense fallback={null}>
                <AiEnhanceSection />
              </Suspense>
            )
          }
        ]
      : [])
  ]

  return (
    <div>
      {!compact && <PanelActions panel="detail" />}
      <PanelSections sections={sections} compact={compact} label={t("common.detail")} panel="detail" />
      {/* The AI Denoise / Super-Resolution controls moved to the Enhancement
          dialog — they now bake into a .DNG rather than run at export. */}
      {!compact && <PanelCaption>{t("develop.detail-panel.ai-denoise-super-resolution")}</PanelCaption>}
    </div>
  )
}
