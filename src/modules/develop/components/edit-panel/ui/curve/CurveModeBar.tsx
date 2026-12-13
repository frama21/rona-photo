import { ChartSpline, RotateCcw } from "lucide-react"
import { Button } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { useCurveReset } from "../../hooks/use-curve-reset.hook"
import {
  CURVE_DOT_CLASS,
  CURVE_MODE_KEY,
  CURVE_MODES,
  CURVE_RING_CLASS
} from "../../constants/tone-curve.constant"
import type { CurveMode } from "../../types/tone-curve.types"

/**
 * The phone Curve bar (DS GraphEditor `cs-tone-bar`), in place of the sheet, tool row and bottom bar while Curve
 * mode is on: the title, the shown mode's reset and Done, over five round mode buttons (a ring in the channel's
 * colour, filled when chosen; Parametric an icon).
 */
export function CurveModeBar(
  props: Readonly<{ mode: CurveMode; onModeChange: (mode: CurveMode) => void; onDone: () => void }>
): React.JSX.Element {
  const { mode, onModeChange, onDone } = props
  const t = useT()
  const { isDefault, reset, label } = useCurveReset(mode)
  return (
    <div className="shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-12 items-center gap-2 px-4">
        <span className="mr-auto text-sm font-medium text-foreground">{t("develop.curve.button")}</span>
        <Button
          variant="text"
          size="small"
          className="size-8"
          label={label}
          disabled={isDefault}
          onClick={reset}
          icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
        />
        <Button variant="tonal" size="small" onClick={onDone}>
          {t("common.done")}
        </Button>
      </div>
      <div
        role="group"
        aria-label={t("develop.curve.button")}
        className="flex h-14 items-center justify-around px-2"
      >
        {CURVE_MODES.map(m => {
          const on = m === mode
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              aria-label={t(CURVE_MODE_KEY[m])}
              onClick={() => onModeChange(m)}
              className={cn(
                "grid size-11 place-items-center rounded-full",
                on ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {m === "parametric" ? (
                <ChartSpline className="size-5" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn("grid size-6 place-items-center rounded-full border-2", CURVE_RING_CLASS[m])}
                >
                  {on ? <span className={cn("size-2.5 rounded-full", CURVE_DOT_CLASS[m])} /> : null}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
