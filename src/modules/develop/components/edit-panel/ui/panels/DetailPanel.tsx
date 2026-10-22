import { lazy, Suspense } from "react"
import { labelOf } from "../../../../helpers/labels.helper"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, PanelCaption, PanelSections } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { SHARPENING, NOISE } from "../../constants/detail-panel.constant"
import { PanelFallback } from "@/shared/components/ui"

// Mobile only: the AI tab loads with its first open (the enhancement pipeline is not needed to edit).
const AiEnhanceSection = lazy(() =>
  import("@/modules/develop/components/ai-enhance").then(m => ({ default: m.AiEnhanceSection }))
)

/** `compact` (mobile) shows Sharpening / Noise Reduction as chips instead of stacking them. */
export function DetailPanel({ compact = false }: Readonly<{ compact?: boolean }>): React.JSX.Element {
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
              <Suspense fallback={<PanelFallback rows={3} />}>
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
