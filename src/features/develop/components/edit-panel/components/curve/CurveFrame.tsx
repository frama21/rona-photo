import { forwardRef } from "react"
import { cn } from "@/shared/helpers/cn.helpers"
import { GRAPH_SIZE } from "../../constants/tone-curve.constants"

/**
 * The square graph of the Curve editor (DS GraphEditor `cs-graph-tone`): a 25/50/75 % grid and a dashed identity
 * diagonal; the curves and handles are its children. In the panel it has the canvas background and a 1 px border;
 * `onPhoto` (phone Curve mode) draws it straight over the photo, in white with the gizmo shadow, `size` px wide.
 */
export const CurveFrame = forwardRef<
  SVGSVGElement,
  Readonly<React.SVGProps<SVGSVGElement> & { children: React.ReactNode; onPhoto?: boolean; size?: number }>
>(function CurveFrame({ children, className, onPhoto, size, style, ...rest }, ref) {
  const q = GRAPH_SIZE / 4
  const grid = onPhoto ? "stroke-white/40" : "stroke-border"
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${GRAPH_SIZE} ${GRAPH_SIZE}`}
      className={cn(
        "block touch-none overflow-visible select-none",
        onPhoto
          ? "drop-shadow-[0_0_1px_var(--scrim)]"
          : "mx-auto aspect-square w-full max-w-64 pointer-coarse:max-w-56 rounded-md bg-canvas shadow-[inset_0_0_0_1px_var(--border)]",
        className
      )}
      style={onPhoto && size ? { width: size, height: size, ...style } : style}
      {...rest}
    >
      {[q, 2 * q, 3 * q].map(v => (
        <g key={v} className={grid} strokeWidth={1}>
          <line x1={v} x2={v} y1={0} y2={GRAPH_SIZE} vectorEffect="non-scaling-stroke" />
          <line x1={0} x2={GRAPH_SIZE} y1={v} y2={v} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {onPhoto ? (
        <rect
          width={GRAPH_SIZE}
          height={GRAPH_SIZE}
          className={cn("fill-none", grid)}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <line
        x1={0}
        y1={GRAPH_SIZE}
        x2={GRAPH_SIZE}
        y2={0}
        className={grid}
        strokeDasharray="4 4"
        vectorEffect="non-scaling-stroke"
      />
      {children}
    </svg>
  )
})
