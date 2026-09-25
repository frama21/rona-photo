import { EFFECTS_PARAMS, type ParamMeta } from "@/shared/entities/edit-settings"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, PanelSections } from "./PanelChrome"
import { useT } from "@/shared/i18n"

/**
 * Slider metadata with a step of 1 and no decimals.
 * @param label - The label.
 * @param min - Minimum.
 * @param max - Maximum.
 * @param defaultValue - Default value.
 * @returns The metadata.
 */
function meta(label: string, min: number, max: number, defaultValue: number): ParamMeta {
  return { label, min, max, step: 1, decimals: 0, defaultValue }
}

const VIGNETTE: Array<{ path: string; meta: ParamMeta }> = [
  { path: "vignette.amount", meta: meta("Amount", -100, 100, 0) },
  { path: "vignette.midpoint", meta: meta("Midpoint", 0, 100, 50) },
  { path: "vignette.feather", meta: meta("Feather", 0, 100, 50) },
  { path: "vignette.roundness", meta: meta("Roundness", -100, 100, 0) }
]

const GRAIN: Array<{ path: string; meta: ParamMeta }> = [
  { path: "grain.amount", meta: meta("Amount", 0, 100, 0) },
  { path: "grain.size", meta: meta("Size", 0, 100, 25) },
  { path: "grain.roughness", meta: meta("Roughness", 0, 100, 50) }
]

/** `compact` (mobile) shows the sections as chips instead of stacking them under headings. */
export function EffectsPanel({ compact = false }: { compact?: boolean }): React.JSX.Element {
  const t = useT()

  const sections = [
    {
      value: "effects",
      label: t("develop.panel.effects"),
      heading: false,
      content: Object.entries(EFFECTS_PARAMS).map(([path, m]) => (
        <AdjustmentSlider key={path} label={m.label} path={path} meta={m} />
      ))
    },
    {
      value: "vignette",
      label: t("develop.effects-panel.vignette"),
      content: VIGNETTE.map(({ path, meta: m }) => (
        <AdjustmentSlider key={path} label={m.label} historyLabel={`Vignette ${m.label}`} path={path} meta={m} />
      ))
    },
    {
      value: "grain",
      label: t("develop.effects-panel.grain"),
      content: GRAIN.map(({ path, meta: m }) => (
        <AdjustmentSlider key={path} label={m.label} historyLabel={`Grain ${m.label}`} path={path} meta={m} />
      ))
    }
  ]

  return (
    <div>
      {!compact && <PanelActions panel="effects" />}
      <PanelSections sections={sections} compact={compact} label={t("develop.panel.effects")} panel="effects" />
    </div>
  )
}
