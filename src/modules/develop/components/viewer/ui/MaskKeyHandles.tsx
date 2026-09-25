/**
 * Keyboard twin of the gradient gizmo (SRS-CTL-012, WCAG 2.5.7): one focusable button per handle, laid over it.
 * Pointer events pass through to the gizmo underneath; Tab reaches a handle and the arrow keys nudge it (Shift = 10 px).
 */
import { useRef } from "react"
import type { LinearMask, RadialMask } from "@/shared/entities/masks"
import { nudgeMaskHandle, type MaskHandle } from "@/shared/entities/masks"
import { announce } from "@/shared/components/a11y"
import { useT, type MessageKey } from "@/shared/i18n"
import { rotateDelta, type Point } from "../helpers/mask-geometry.helper"
import { useEditorStore } from "../../../stores/editor.store"

const LABELS: Record<MaskHandle, MessageKey> = {
  start: "develop.mask-handles.start",
  end: "develop.mask-handles.end",
  center: "develop.mask-handles.center",
  rx: "develop.mask-handles.radius-x",
  ry: "develop.mask-handles.radius-y"
}

export function MaskKeyHandles({
  mask,
  toDisplay,
  fullDispW,
  fullDispH
}: {
  mask: LinearMask | RadialMask
  toDisplay: (p: Point) => Point
  fullDispW: number
  fullDispH: number
}) {
  const t = useT()
  const nudgedRef = useRef(false)

  const handles: Array<{ handle: MaskHandle; at: Point }> =
    mask.kind === "linear"
      ? [
          { handle: "start", at: toDisplay({ x: mask.x0, y: mask.y0 }) },
          { handle: "end", at: toDisplay({ x: mask.x1, y: mask.y1 }) }
        ]
      : (() => {
          const c = toDisplay({ x: mask.cx, y: mask.cy })
          /**
           * A point offset from the ellipse centre, rotated with the ellipse.
           * @param dx - Offset along the ellipse's x axis.
           * @param dy - Offset along its y axis.
           * @returns The point.
           */
          const at = (dx: number, dy: number): Point => {
            const d = rotateDelta({ x: dx, y: dy }, mask.angle)
            return { x: c.x + d.x, y: c.y + d.y }
          }
          return [
            { handle: "center" as const, at: c },
            { handle: "rx" as const, at: at(mask.rx * fullDispW, 0) },
            { handle: "ry" as const, at: at(0, mask.ry * fullDispH) }
          ]
        })()

  /**
   * Nudges a gradient handle with the arrow keys.
   * @param handle - The focused handle.
   * @param e - The keyboard event.
   */
  const onKeyDown = (handle: MaskHandle, e: React.KeyboardEvent) => {
    const editor = useEditorStore.getState()
    const current = editor.masks.find(m => m.id === mask.id)
    if (!current || (current.kind !== "linear" && current.kind !== "radial")) return
    const patch = nudgeMaskHandle(current, handle, e.key, e.shiftKey, { width: fullDispW, height: fullDispH })
    if (!patch) return
    e.preventDefault()
    e.stopPropagation()
    editor.updateMask(mask.id, patch)
    nudgedRef.current = true
    const after = useEditorStore.getState().masks.find(m => m.id === mask.id)
    if (after?.kind === "linear" || after?.kind === "radial") {
      const value =
        handle === "rx" && after.kind === "radial"
          ? `${(after.rx * 100).toFixed(1)}%`
          : handle === "ry" && after.kind === "radial"
            ? `${(after.ry * 100).toFixed(1)}%`
            : handle === "end" && after.kind === "linear"
              ? `${(after.x1 * 100).toFixed(1)}%, ${(after.y1 * 100).toFixed(1)}%`
              : handle === "start" && after.kind === "linear"
                ? `${(after.x0 * 100).toFixed(1)}%, ${(after.y0 * 100).toFixed(1)}%`
                : after.kind === "radial"
                  ? `${(after.cx * 100).toFixed(1)}%, ${(after.cy * 100).toFixed(1)}%`
                  : ""
      announce(`${t(LABELS[handle])} ${value}`)
    }
  }

  // One history entry per key press or hold, not per repeat.
  /**
   * Commits a nudge when the arrow key is released.
   * @param e - The keyboard event.
   */
  const onKeyUp = (e: React.KeyboardEvent) => {
    if (nudgedRef.current && e.key.startsWith("Arrow")) {
      nudgedRef.current = false
      useEditorStore.getState().commitHistory(mask.kind === "linear" ? "Linear gradient" : "Radial gradient")
    }
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {handles.map(({ handle, at }) => (
        <button
          key={handle}
          type="button"
          aria-label={t(LABELS[handle])}
          className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ left: at.x, top: at.y }}
          onKeyDown={e => onKeyDown(handle, e)}
          onKeyUp={onKeyUp}
        />
      ))}
    </div>
  )
}
