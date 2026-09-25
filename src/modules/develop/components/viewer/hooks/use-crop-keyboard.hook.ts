/** Keyboard of the crop tool (mounted only while the tool is active): Enter commits, Escape reverts, arrows nudge. */
import { useEffect, useRef, type RefObject } from "react"
import { clampCropRect } from "@/core/render/helpers/crop-math.helper"
import { commitCrop } from "../helpers/crop-actions.helper"
import type { CropRect } from "../helpers/crop-drag.helper"
import { useEditorStore } from "../../../stores/editor.store"

/** The crop as it was when the tool was entered — Escape restores it. */
interface CropSnapshot {
  rect: CropRect
  angle: number
  enabled: boolean
}

/**
 * Keyboard for the crop tool: Enter applies, Escape reverts to the snapshot, X swaps orientation; arrows nudge (committed on key up).
 * @param dispW - Displayed width.
 * @param dispH - Displayed height.
 * @param snapshotRef - The crop as it was when the tool opened.
 */
export function useCropKeyboard(dispW: number, dispH: number, snapshotRef: RefObject<CropSnapshot>): void {
  const nudgedRef = useRef(false)

  useEffect(() => {
    /**
     * Whether the key belongs to a text field.
     * @param t - The event target.
     * @returns True for inputs and editable content.
     */
    const ignores = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.tagName === "INPUT" ||
        t.tagName === "TEXTAREA" ||
        t.isContentEditable ||
        t.closest('button, [role="listbox"], [role="dialog"]') !== null)

    /**
     * Handles the crop tool's keys.
     * @param e - The keyboard event.
     */
    const onKeyDown = (e: KeyboardEvent) => {
      if (ignores(e.target)) return
      const editor = useEditorStore.getState()

      if (e.key === "Enter") {
        e.preventDefault()
        commitCrop()
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        const snap = snapshotRef.current
        editor.setAdjustment("crop.rect", { ...snap.rect })
        editor.setAdjustment("crop.angle", snap.angle)
        editor.setAdjustment("crop.enabled", snap.enabled)
        editor.setActiveTool("none")
        return
      }

      const step = e.shiftKey ? 10 : 1
      let dxPx = 0
      let dyPx = 0
      if (e.key === "ArrowLeft") dxPx = -step
      else if (e.key === "ArrowRight") dxPx = step
      else if (e.key === "ArrowUp") dyPx = -step
      else if (e.key === "ArrowDown") dyPx = step
      else return

      e.preventDefault()
      const cur = editor.editSettings.crop.rect
      const next = clampCropRect({
        ...cur,
        x: cur.x + (dispW > 0 ? dxPx / dispW : 0),
        y: cur.y + (dispH > 0 ? dyPx / dispH : 0)
      })
      nudgedRef.current = true
      editor.setAdjustment("crop.enabled", true)
      editor.setAdjustment("crop.rect", next)
    }

    // One history entry per key press/hold rather than per repeat.
    /**
     * Commits a keyboard nudge when the arrow key is released.
     * @param e - The keyboard event.
     */
    const onKeyUp = (e: KeyboardEvent) => {
      if (!nudgedRef.current) return
      if (!e.key.startsWith("Arrow")) return
      nudgedRef.current = false
      useEditorStore.getState().commitHistory("Crop")
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
    }
  }, [dispW, dispH, snapshotRef])
}
