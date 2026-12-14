import { RotateCcw } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { CurveChannel } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores"
import { useCurveReset } from "../../hooks/useCurveReset"
import { CURVE_MODE_KEY, CURVE_MODES } from "../../constants/tone-curve.constants"
import type { CurveMode } from "../../types"
import { CurveModeIcon } from "./CurveModeIcon"
import { ParametricCurve } from "./ParametricCurve"
import { PointCurveGraph } from "./PointCurveGraph"

/**
 * The Curve editor in the Light panel (DS GraphEditor, "Kurva nada RONA"): round icon tabs for RGB, Red, Green, Blue and
 * Parametric, the graph of the chosen one, and a reset for that one only.
 */
export function ToneCurveEditor(props: Readonly<{ id?: string }>): React.JSX.Element {
  const t = useT()
  const [mode, setMode] = useState<CurveMode>("rgb")
  const curve = useEditorStore(s => s.editSettings.toneCurve)
  const rootRef = useRef<HTMLDivElement>(null)
  // Opening brings the whole editor into view: in the phone sheet it would otherwise start below the fold, and the
  // graph itself does not scroll the sheet (dragging there edits the curve).
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: "nearest" })
  }, [])
  /**
   * The translated name of a mode.
   * @param m - The mode.
   * @returns Its chip label.
   */
  const label = (m: CurveMode): string => t(CURVE_MODE_KEY[m])

  const { isDefault: modeIsDefault, reset: resetMode, label: resetLabel } = useCurveReset(mode)

  return (
    <div ref={rootRef} id={props.id} className="mb-2 scroll-mt-2">
      <ChipTabs
        aria-label={t("develop.curve.button")}
        value={mode}
        onValueChange={v => setMode(v as CurveMode)}
        keepScroll
        trailing={
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="text"
                  size="small"
                  className="h-6 w-6 shrink-0 pointer-coarse:size-8"
                  label={resetLabel}
                  disabled={modeIsDefault}
                  onClick={resetMode}
                  icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                />
              }
            />
            <TooltipContent side="left" className="text-xs">
              {resetLabel}
            </TooltipContent>
          </Tooltip>
        }
        tabs={CURVE_MODES.map(m => ({
          value: m,
          label: label(m),
          icon: <CurveModeIcon mode={m} on={m === mode} size="small" />,
          content:
            m === "parametric" ? (
              <ParametricCurve curve={curve} label={label(m)} />
            ) : (
              <PointCurveGraph channel={m as CurveChannel} curve={curve} label={label(m)} />
            )
        }))}
      />
    </div>
  )
}
