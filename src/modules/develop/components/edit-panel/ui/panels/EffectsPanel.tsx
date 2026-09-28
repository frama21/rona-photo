import { EFFECTS_PARAMS } from "@/shared/entities/edit-settings"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, PanelSections } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { VIGNETTE, GRAIN } from "../../constants/effects-panel.constant"

/** `compact` (mobile) shows the sections as chips instead of stacking them under headings. */
export function EffectsPanel({ compact = false }: Readonly<{ compact?: boolean }>): React.JSX.Element {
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
