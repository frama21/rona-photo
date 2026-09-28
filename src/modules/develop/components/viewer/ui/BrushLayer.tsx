import type { Point } from "@/modules/develop/components/viewer/types/mask-geometry.types"
import type { BrushSettings } from "@/modules/develop/components/viewer/types/brush-layer.types"

/** Brush tool: the live (not yet committed) stroke trail and the two-ring cursor. */
export function BrushLayer({
  brush,
  livePoints,
  cursor,
  dispW,
  dispH,
  toDisplay,
  filterId
}: Readonly<{
  brush: BrushSettings
  livePoints: Point[] | null
  cursor: Point | null
  dispW: number
  dispH: number
  toDisplay: (p: Point) => Point
  filterId: string
}>) {
  // Flow is the stamp's peak alpha in brush-raster.ts (floored at 5% so a
  // stroke is never truly invisible); mirror that here scaled for on-screen
  // visibility so dragging the Flow slider visibly changes the live trail.
  const flowOpacity = Math.max(brush.flow / 100, 0.08) * 0.7
  // The committed raster gives a stroke's cross-section a LINEAR ramp from
  // full strength at r = size/2 * hardness * 0.9 down to 0 at r = size/2
  // (see rasterizeStrokeCoverage in brush-raster.ts — mirrors the
  // inner-ring cursor radius below). A linear ramp of width W is exactly
  // what a hard step looks like after a W-wide box blur, and a box filter
  // of width W has standard deviation W/sqrt(12); using that same std
  // deviation for this SVG feGaussianBlur is the closest single-number
  // Gaussian match to the real falloff shape, so the live-drag preview
  // doesn't visibly "snap" narrower the instant the stroke commits. Still
  // an approximation (Gaussian vs. linear-ramp profile), not a promise of
  // pixel-identical edges.
  const hardness = 1 - brush.feather / 100
  const featherWidthPx = (brush.size / 2) * (1 - hardness * 0.9)
  const featherBlur = featherWidthPx / Math.sqrt(12)
  return (
    <g>
      {livePoints && livePoints.length > 0 && (
        <>
          <defs>
            {/* userSpaceOnUse with an explicit region, not the objectBoundingBox
                default: a mostly-straight (or perfectly vertical/horizontal)
                polyline has a near-zero-width geometry bbox — which excludes
                stroke-width entirely — so a percentage-based filter region
                clips the blurred stroke down to a thin, sharp-edged sliver
                instead of a soft trail. Sizing it to the whole canvas avoids
                ever computing (and getting wrong) a per-stroke bounding box. */}
            <filter id={filterId} filterUnits="userSpaceOnUse" x={0} y={0} width={dispW} height={dispH}>
              <feGaussianBlur stdDeviation={featherBlur} />
            </filter>
          </defs>
          <polyline
            points={livePoints
              .map(p => {
                const d = toDisplay(p)
                return `${d.x},${d.y}`
              })
              .join(" ")}
            fill="none"
            // Paint strokes preview in the same red as the real mask
            // overlay (shaders.ts's fixed vec3(1.0,0.15,0.15) tint, not a
            // themed token) so the live trail never implies a different
            // result than what actually gets painted. Erase previews in a
            // neutral color instead, since it removes rather than adds.
            stroke={brush.erase ? "currentColor" : "rgb(255, 38, 38)"}
            strokeWidth={brush.size}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={flowOpacity}
            filter={`url(#${filterId})`}
            className={brush.erase ? "text-foreground" : undefined}
          />
        </>
      )}
      {cursor && (
        <>
          {/* Outer ring: full brush extent, including the feathered falloff. */}
          <circle
            cx={cursor.x}
            cy={cursor.y}
            r={Math.max(2, brush.size / 2)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            className="text-foreground"
            opacity={0.4}
          />
          {/* Inner ring: the hard, full-strength core — same falloff math as
              the real stamp in brush-raster.ts, so the cursor never lies
              about what a stroke will actually look like. */}
          <circle
            cx={cursor.x}
            cy={cursor.y}
            r={Math.max(1, (brush.size / 2) * (1 - brush.feather / 100) * 0.9)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            className="text-foreground"
            opacity={0.9}
          />
        </>
      )}
    </g>
  )
}
