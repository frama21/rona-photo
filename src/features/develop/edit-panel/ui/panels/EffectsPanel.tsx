import { EFFECTS_PARAMS, type ParamMeta } from "@engine/domain/edit-settings"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { GroupHeading, PanelActions } from "./PanelChrome"
import { useT } from "@shared/i18n"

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

export function EffectsPanel(props: { compact?: boolean }): React.JSX.Element {
  const t = useT()

  const { compact } = props
  return (
    <div>
      <PanelActions panel="effects" />
      {Object.entries(EFFECTS_PARAMS).map(([path, m]) => (
        <AdjustmentSlider key={path} label={m.label} path={path} meta={m} compact={compact} />
      ))}
      <GroupHeading>{t("develop.effects-panel.vignette")}</GroupHeading>
      {VIGNETTE.map(({ path, meta: m }) => (
        <AdjustmentSlider
          key={path}
          label={m.label}
          historyLabel={`Vignette ${m.label}`}
          path={path}
          meta={m}
          compact={compact}
        />
      ))}
      <GroupHeading>{t("develop.effects-panel.grain")}</GroupHeading>
      {GRAIN.map(({ path, meta: m }) => (
        <AdjustmentSlider
          key={path}
          label={m.label}
          historyLabel={`Grain ${m.label}`}
          path={path}
          meta={m}
          compact={compact}
        />
      ))}
    </div>
  )
}
