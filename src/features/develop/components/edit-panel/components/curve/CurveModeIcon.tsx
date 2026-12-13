import { ChartSpline } from "lucide-react"
import { cn } from "@/shared/helpers"
import { CURVE_DOT_CLASS, CURVE_RING_CLASS } from "./constants"
import type { CurveMode } from "../../types"

/**
 * The mark of one Curve mode (DS GraphEditor `cs-tone-ring`): a ring in the channel's colour (RGB in `fg`), a dot in it
 * when chosen; Parametric is the `chart-spline` icon. One shape for the inline tabs and the phone Curve bar.
 */
export function CurveModeIcon(
  props: Readonly<{ mode: CurveMode; on: boolean; size: "small" | "large" }>
): React.JSX.Element {
  const { mode, on, size } = props
  const large = size === "large"
  if (mode === "parametric") return <ChartSpline className={large ? "size-5" : "size-4"} aria-hidden="true" />
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid place-items-center rounded-full border-2",
        large ? "size-6" : "size-5",
        CURVE_RING_CLASS[mode]
      )}
    >
      {on ? <span className={cn("rounded-full", large ? "size-2.5" : "size-2", CURVE_DOT_CLASS[mode])} /> : null}
    </span>
  )
}
