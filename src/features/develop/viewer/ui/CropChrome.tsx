/** Presentation of the crop overlay: dimmed surround, rect + guides, drag zones, handles, angle readout, hint. */
import type { PointerEvent as ReactPointerEvent } from "react"
import { cn } from "@shared/lib/cn"
import type { DragMode } from "../lib/crop-drag"
import { useLocale, useT } from "@shared/i18n"
import { formatSigned } from "@shared/lib/format"

const HANDLE_CURSORS: Record<Exclude<DragMode, "move">, string> = {
  nw: "cursor-nwse-resize",
  se: "cursor-nwse-resize",
  ne: "cursor-nesw-resize",
  sw: "cursor-nesw-resize",
  n: "cursor-ns-resize",
  s: "cursor-ns-resize",
  e: "cursor-ew-resize",
  w: "cursor-ew-resize"
}

/** Fine rotation guide spacing in display px. */
export const FINE_GRID_PX = 24

function formatAngle(angle: number, locale: string): string {
  return `${formatSigned(angle, 1, locale)}°`
}

export interface CropChromeProps {
  dispW: number
  dispH: number
  /** Crop rect in display px. */
  rx: number
  ry: number
  rw: number
  rh: number
  guideLines: Array<{ x1: number; y1: number; x2: number; y2: number }>
  straightening: boolean
  badge: { x: number; y: number; angle: number } | null
  hintVisible: boolean
  onStartDrag: (mode: DragMode) => (e: ReactPointerEvent) => void
}

export function CropChrome({
  dispW,
  dispH,
  rx,
  ry,
  rw,
  rh,
  guideLines,
  straightening,
  badge,
  hintVisible,
  onStartDrag
}: CropChromeProps) {
  const t = useT()
  const locale = useLocale()

  const fineCols = straightening
    ? Array.from({ length: Math.max(0, Math.ceil(rw / FINE_GRID_PX) - 1) }, (_, i) => (i + 1) * FINE_GRID_PX)
    : []
  const fineRows = straightening
    ? Array.from({ length: Math.max(0, Math.ceil(rh / FINE_GRID_PX) - 1) }, (_, i) => (i + 1) * FINE_GRID_PX)
    : []

  const handles: Array<{ mode: Exclude<DragMode, "move">; left: number; top: number }> = [
    { mode: "nw", left: rx, top: ry },
    { mode: "n", left: rx + rw / 2, top: ry },
    { mode: "ne", left: rx + rw, top: ry },
    { mode: "e", left: rx + rw, top: ry + rh / 2 },
    { mode: "se", left: rx + rw, top: ry + rh },
    { mode: "s", left: rx + rw / 2, top: ry + rh },
    { mode: "sw", left: rx, top: ry + rh },
    { mode: "w", left: rx, top: ry + rh / 2 }
  ]

  const edges: Array<{ mode: Exclude<DragMode, "move">; style: React.CSSProperties; cls: string }> = [
    {
      mode: "n",
      style: { left: rx + 10, top: ry - 6, width: Math.max(0, rw - 20), height: 12 },
      cls: "cursor-ns-resize"
    },
    {
      mode: "s",
      style: { left: rx + 10, top: ry + rh - 6, width: Math.max(0, rw - 20), height: 12 },
      cls: "cursor-ns-resize"
    },
    {
      mode: "w",
      style: { left: rx - 6, top: ry + 10, width: 12, height: Math.max(0, rh - 20) },
      cls: "cursor-ew-resize"
    },
    {
      mode: "e",
      style: { left: rx + rw - 6, top: ry + 10, width: 12, height: Math.max(0, rh - 20) },
      cls: "cursor-ew-resize"
    }
  ]

  return (
    <>
      {/* Dim outside the crop rect (pointer-transparent → drags reach the root) */}
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: 0, top: 0, width: dispW, height: ry }}
      />
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: 0, top: ry + rh, width: dispW, height: Math.max(0, dispH - ry - rh) }}
      />
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: 0, top: ry, width: rx, height: rh }}
      />
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: rx + rw, top: ry, width: Math.max(0, dispW - rx - rw), height: rh }}
      />

      {/* Crop rect border + inner move area */}
      <div
        className="absolute cursor-move border border-foreground/90"
        style={{ left: rx, top: ry, width: rw, height: rh }}
        onPointerDown={onStartDrag("move")}
      >
        {/* Composition guide (PRD §4.4.7) — one SVG so the diagonal and
            triangle guides can draw arbitrary lines, not just axis-aligned. */}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox={`0 0 ${Math.max(rw, 1)} ${Math.max(rh, 1)}`}
          preserveAspectRatio="none"
        >
          {guideLines.map((line, i) => (
            <line
              key={i}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className="text-foreground/40"
            />
          ))}
        </svg>
        {/* Fine guide grid while straightening (~24px) */}
        {fineCols.map(px => (
          <div
            key={`fv${px}`}
            className="pointer-events-none absolute top-0 h-full w-px bg-foreground/20"
            style={{ left: px }}
          />
        ))}
        {fineRows.map(px => (
          <div
            key={`fh${px}`}
            className="pointer-events-none absolute left-0 h-px w-full bg-foreground/20"
            style={{ top: px }}
          />
        ))}
      </div>

      {/* Edge drag zones (12px hit area) */}
      {edges.map(edge => (
        <div
          key={edge.mode}
          className={`absolute ${edge.cls}`}
          style={edge.style}
          onPointerDown={onStartDrag(edge.mode)}
        />
      ))}

      {/* Corner + edge handles: 16px hit area, 10px visual */}
      {handles.map(h => (
        <div
          key={h.mode}
          className={`absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center ${HANDLE_CURSORS[h.mode]}`}
          style={{ left: h.left, top: h.top }}
          onPointerDown={onStartDrag(h.mode)}
        >
          <span aria-hidden="true" className="h-2.5 w-2.5 border border-background bg-foreground" />
        </div>
      ))}

      {/* Live angle readout next to the cursor */}
      {badge && (
        <div
          className="pointer-events-none absolute z-20 rounded border border-panel-border bg-toolbar/90 px-1.5 py-0.5 font-mono text-xs text-foreground backdrop-blur"
          style={{ left: badge.x + 14, top: badge.y + 14 }}
        >
          {formatAngle(badge.angle, locale)}
        </div>
      )}

      {/* One-time hint */}
      <div
        className={cn(
          "pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded bg-toolbar/80 px-2 py-0.5 text-xs text-muted-foreground backdrop-blur transition-opacity duration-500",
          hintVisible ? "opacity-100" : "opacity-0"
        )}
      >
        {t("develop.crop-chrome.drag-outside-the-crop")}
      </div>
    </>
  )
}
