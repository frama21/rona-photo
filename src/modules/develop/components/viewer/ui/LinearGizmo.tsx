import type { LinearMask } from "@/shared/entities/masks"
import type { Point } from "@/modules/develop/components/viewer/types/mask-geometry.types"

/** Linear gradient: two dashed full-width lines (full / zero effect) joined by the gradient axis and its two handles. */
export function LinearGizmo({ mask, toDisplay }: Readonly<{ mask: LinearMask; toDisplay: (p: Point) => Point }>) {
  const p0 = toDisplay({ x: mask.x0, y: mask.y0 })
  const p1 = toDisplay({ x: mask.x1, y: mask.y1 })
  const len = Math.hypot(p1.x - p0.x, p1.y - p0.y)
  const nx = len > 0 ? -(p1.y - p0.y) / len : 1
  const ny = len > 0 ? (p1.x - p0.x) / len : 0
  const G = 4000
  return (
    <g className="text-status-info">
      {len > 0 && (
        <>
          <line
            x1={p0.x - nx * G}
            y1={p0.y - ny * G}
            x2={p0.x + nx * G}
            y2={p0.y + ny * G}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="6 4"
            opacity={0.7}
          />
          <line
            x1={p1.x - nx * G}
            y1={p1.y - ny * G}
            x2={p1.x + nx * G}
            y2={p1.y + ny * G}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="6 4"
            opacity={0.7}
          />
        </>
      )}
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="currentColor" strokeWidth={1.5} />
      <circle cx={p0.x} cy={p0.y} r={6} fill="currentColor" stroke="currentColor" />
      <circle cx={p1.x} cy={p1.y} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
    </g>
  )
}
