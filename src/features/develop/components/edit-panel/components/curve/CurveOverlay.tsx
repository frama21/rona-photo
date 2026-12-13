import { useEffect, useState } from "react"
import type { CurveChannel } from "@/shared/entities/edit-settings"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"
import {
  CURVE_MODE_KEY,
  CURVE_PHOTO_BELOW,
  CURVE_PHOTO_BELOW_PARAMETRIC
} from "../../constants/tone-curve.constants"
import type { CurveMode } from "../../types/tone-curve.types"
import { ParametricCurve } from "./ParametricCurve"
import { PointCurveGraph } from "./PointCurveGraph"

/**
 * Phone Curve mode (DS GraphEditor): the graph drawn straight over the photo, square and as large as the space
 * between the top bar and the Curve bar allows. Only the graph and its track take touches; the photo stays visible.
 */
export function CurveOverlay(props: Readonly<{ mode: CurveMode; bottom: number }>): React.JSX.Element {
  const { mode, bottom } = props
  const t = useT()
  const curve = useEditorStore(s => s.editSettings.toneCurve)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const [area, setArea] = useState({ w: 0, h: 0 })
  useEffect(() => {
    if (!box) return
    const ro = new ResizeObserver(([e]) => setArea({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(box)
    return () => ro.disconnect()
  }, [box])
  const below = mode === "parametric" ? CURVE_PHOTO_BELOW_PARAMETRIC : CURVE_PHOTO_BELOW
  const size = Math.floor(Math.max(0, Math.min(area.w, area.h - below)))
  const label = t(CURVE_MODE_KEY[mode])

  return (
    <div
      ref={setBox}
      className="pointer-events-none absolute inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] z-(--z-sheet) flex items-center justify-center p-4 md:hidden"
      style={{ bottom }}
    >
      {size > 0 ? (
        <div className="pointer-events-auto">
          {mode === "parametric" ? (
            <ParametricCurve curve={curve} label={label} onPhoto size={size} />
          ) : (
            <PointCurveGraph channel={mode as CurveChannel} curve={curve} label={label} onPhoto size={size} />
          )}
        </div>
      ) : null}
    </div>
  )
}
