import { lazy, Suspense } from "react"
import { labelOf } from "../../../../helpers/labels.helper"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelSections } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { SHARPENING, NOISE } from "../../constants/detail-panel.constant"
import { Button, PanelFallback } from "@/shared/components/ui"
import { useAppStore } from "@/app/stores"
import { useEditingImage } from "@/modules/develop/hooks/use-editing-image.hook"

// Mobile only: the AI tab loads with its first open (the enhancement pipeline is not needed to edit).
const AiEnhanceSection = lazy(() =>
  import("@/modules/develop/components/ai-enhance").then(m => ({ default: m.AiEnhanceSection }))
)

/** `compact` (mobile) shows Sharpening / Noise Reduction as chips instead of stacking them. */
export function DetailPanel({ compact = false }: Readonly<{ compact?: boolean }>): React.JSX.Element {
  const t = useT()
  const image = useEditingImage()
  const openModal = useAppStore(st => st.ui.openModal)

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
      <PanelSections sections={sections} compact={compact} label={t("common.detail")} panel="detail" />
      {/* Both open the Enhancement dialog (same action as the right-click menu); the AI ops bake into a .DNG. */}
      {!compact && image ? (
        <div className="mt-3 flex gap-2">
          {(["ai-denoise", "super-resolution"] as const).map(key => (
            <Button
              key={key}
              variant="outlined"
              size="small"
              className="h-8 min-w-0 flex-1 text-xs"
              onClick={() => openModal("enhance", { imageIds: [image.id] })}
            >
              {t(`develop.detail-panel.${key}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
