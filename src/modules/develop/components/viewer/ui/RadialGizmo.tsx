import type { RadialMask } from "@/shared/entities/masks"
import { ROTATE_HANDLE_GAP } from "@/modules/develop/components/viewer/constants/mask-geometry.constant"
import type { Point } from "@/modules/develop/components/viewer/types/mask-geometry.types"
import { useEditorStore } from "../../../stores/editor.store"

/** Radial gradient: ellipse, radius handles and a rotate handle (double-click resets the angle to 0°). */
export function RadialGizmo({
  mask,
  toDisplay,
  fullDispW,
  fullDispH,
  rotating
}: Readonly<{
  mask: RadialMask
  toDisplay: (p: Point) => Point
  fullDispW: number
  fullDispH: number
  rotating: boolean
}>) {
  const c = toDisplay({ x: mask.cx, y: mask.cy })
  const rxPx = mask.rx * fullDispW
  const ryPx = mask.ry * fullDispH
  const rotateY = c.y - ryPx - ROTATE_HANDLE_GAP
  return (
    <g className="text-status-info" transform={mask.angle ? `rotate(${mask.angle} ${c.x} ${c.y})` : undefined}>
      <ellipse cx={c.x} cy={c.y} rx={rxPx} ry={ryPx} fill="none" stroke="currentColor" strokeWidth={1.5} />
      <circle cx={c.x} cy={c.y} r={3} fill="currentColor" />
      <circle cx={c.x + rxPx} cy={c.y} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
      <circle cx={c.x} cy={c.y + ryPx} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
      <line
        x1={c.x}
        y1={c.y - ryPx}
        x2={c.x}
        y2={rotateY}
        stroke="currentColor"
        strokeWidth={1}
        strokeDasharray="2 2"
        opacity={0.6}
      />
      <circle
        cx={c.x}
        cy={rotateY}
        r={6}
        fill={rotating ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={2}
        className="cursor-grab"
        onDoubleClick={e => {
          e.stopPropagation()
          const editor = useEditorStore.getState()
          editor.updateMask(mask.id, { angle: 0 })
          editor.commitHistory("Mask Angle 0°")
        }}
      />
    </g>
  )
}
