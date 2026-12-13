/**
 * Keyboard twin of the gradient gizmo (SRS-CTL-012, WCAG 2.5.7): one focusable button per handle, laid over it.
 * Pointer events pass through to the gizmo underneath; Tab reaches a handle and the arrow keys nudge it (Shift = 10 px).
 */

import { useRef } from "react"
import { nudgeMaskHandle, type LinearMask, type MaskHandle, type RadialMask } from "@/shared/entities/masks"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { maskHandlePositions, maskHandleValueText } from "../helpers/mask-key-handles.helpers"
import type { Point } from "@/features/develop/components/viewer/types/mask-geometry.types"
import { useEditorStore } from "../../../stores/editor.store"
import { LABELS } from "@/features/develop/components/viewer/constants/mask-key-handles.constants"

export function MaskKeyHandles({
  mask,
  toDisplay,
  fullDispW,
  fullDispH
}: Readonly<{
  mask: LinearMask | RadialMask
  toDisplay: (p: Point) => Point
  fullDispW: number
  fullDispH: number
}>) {
  const t = useT()
  const nudgedRef = useRef(false)

  const handles = maskHandlePositions(mask, toDisplay, fullDispW, fullDispH)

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
      const value = maskHandleValueText(handle, after)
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
    <div className="pointer-events-none absolute inset-0 z-(--z-panel)">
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
