/** Keyboard twin of the spot rings (SRS-CTL-013, WCAG 2.5.7): a focusable button on each ring; arrows nudge it. */

import { useRef } from "react"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import type { RetouchSpot } from "@/shared/entities/edit-settings"
import { nudgeSpot } from "../helpers/retouch-keys.helpers"
import type { SpotRing } from "@/features/develop/components/viewer/types/retouch-keys.types"
import { useEditorStore } from "../../../stores/editor.store"
import type { Point } from "@/features/develop/components/viewer/types/retouch-key-handles.types"
import { HISTORY } from "@/features/develop/components/viewer/constants/retouch-key-handles.constants"

export function RetouchKeyHandles({
  spots,
  toDisplay,
  fullDispW,
  fullDispH
}: Readonly<{
  spots: RetouchSpot[]
  toDisplay: (p: Point) => Point
  fullDispW: number
  fullDispH: number
}>) {
  const t = useT()
  const nudgedRef = useRef<RetouchSpot["mode"] | null>(null)

  /**
   * Nudges a spot's ring with the arrow keys; Delete removes the spot.
   * @param id - The spot id.
   * @param ring - Destination or source ring.
   * @param number - The spot's number, for the announcement.
   * @param e - The keyboard event.
   */
  const onKeyDown = (id: string, ring: SpotRing, number: number, e: React.KeyboardEvent) => {
    const editor = useEditorStore.getState()
    const spot = editor.editSettings.retouch.find(s => s.id === id)
    if (!spot) return
    const patch = nudgeSpot(spot, ring, e.key, e.shiftKey, { width: fullDispW, height: fullDispH })
    if (!patch) return
    e.preventDefault()
    e.stopPropagation()
    editor.setAdjustment(
      "retouch",
      editor.editSettings.retouch.map(s => (s.id === id ? { ...s, ...patch } : s))
    )
    nudgedRef.current = spot.mode
    const x = (patch.dstX ?? patch.srcX ?? 0) * 100
    const y = (patch.dstY ?? patch.srcY ?? 0) * 100
    announce(
      t(ring === "dst" ? "develop.retouch-handles.moved-destination" : "develop.retouch-handles.moved-source", {
        number,
        x: x.toFixed(1),
        y: y.toFixed(1)
      })
    )
  }

  /**
   * Commits a nudge when the arrow key is released.
   * @param e - The keyboard event.
   */
  const onKeyUp = (e: React.KeyboardEvent) => {
    if (nudgedRef.current && e.key.startsWith("Arrow")) {
      useEditorStore.getState().commitHistory(HISTORY[nudgedRef.current])
      nudgedRef.current = null
    }
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-(--z-panel)">
      {spots.flatMap((spot, i) => {
        const rings: Array<{ ring: SpotRing; at: Point }> = [
          { ring: "dst", at: toDisplay({ x: spot.dstX, y: spot.dstY }) }
        ]
        if (spot.mode !== "redeye") rings.push({ ring: "src", at: toDisplay({ x: spot.srcX, y: spot.srcY }) })
        return rings.map(({ ring, at }) => (
          <button
            key={`${spot.id}-${ring}`}
            type="button"
            aria-label={t(
              ring === "dst" ? "develop.retouch-handles.destination" : "develop.retouch-handles.source",
              { number: i + 1 }
            )}
            className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ left: at.x, top: at.y }}
            onKeyDown={e => onKeyDown(spot.id, ring, i + 1, e)}
            onKeyUp={onKeyUp}
          />
        ))
      })}
    </div>
  )
}
