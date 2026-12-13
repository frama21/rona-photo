import { createDefaultToneCurve, isStraightCurve } from "@/shared/entities/edit-settings"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { CURVE_MODE_HISTORY, CURVE_MODE_KEY, PARAMETRIC_FIELDS } from "../constants/tone-curve.constants"
import type { CurveMode } from "../types/tone-curve.types"

/**
 * The per-mode Curve reset shared by the panel editor and the phone Curve bar.
 * @param mode - The mode shown.
 * @returns Whether that mode is still at its default, its reset (one undo step) and the reset's label.
 */
export function useCurveReset(mode: CurveMode): { isDefault: boolean; reset: () => void; label: string } {
  const t = useT()
  const curve = useEditorStore(s => s.editSettings.toneCurve)
  const defaults = createDefaultToneCurve()
  const isDefault =
    mode === "parametric" ? PARAMETRIC_FIELDS.every(f => curve[f] === defaults[f]) : isStraightCurve(curve[mode])
  /** Puts the shown mode back to straight / zero, as one undo step. */
  const reset = (): void => {
    const editor = useEditorStore.getState()
    if (mode === "parametric")
      for (const f of PARAMETRIC_FIELDS) editor.setAdjustment(`toneCurve.${f}`, defaults[f])
    else editor.setAdjustment(`toneCurve.${mode}`, defaults[mode])
    editor.commitHistory(`Reset Curve ${CURVE_MODE_HISTORY[mode]}`)
  }
  return { isDefault, reset, label: t("develop.curve.reset", { mode: t(CURVE_MODE_KEY[mode]) }) }
}
