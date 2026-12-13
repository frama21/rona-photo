import { useRef, type KeyboardEvent } from "react"
import type { WatermarkSettings } from "@/shared/entities/preset"
import { WATERMARK_POSITIONS } from "@/features/export/constants/export-form.constants"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"

/**
 * Nine dots over the preview (top/middle/bottom × left/center/right): tap one to put the watermark there. One tab stop;
 * arrow keys move between the dots, Enter/Space picks (WCAG 2.1.1).
 * @param props - `value`: the current position; `onChange`.
 * @returns The grid.
 */
export function PositionGrid({
  value,
  onChange
}: Readonly<{
  value: WatermarkSettings["position"]
  onChange: (position: WatermarkSettings["position"]) => void
}>) {
  const t = useT()
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const current = Math.max(
    0,
    WATERMARK_POSITIONS.findIndex(p => p.value === value)
  )

  /**
   * Arrow keys move focus (and the choice) across the 3×3 grid.
   * @param e - The key event.
   * @param i - The focused dot.
   */
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    const col = i % 3
    if ((e.key === "ArrowLeft" && col === 0) || (e.key === "ArrowRight" && col === 2)) return
    const next = i + step
    if (next < 0 || next > 8) return
    onChange(WATERMARK_POSITIONS[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("export.watermark.position-group")}
      className="absolute inset-0 grid grid-cols-3 grid-rows-3 p-2"
    >
      {WATERMARK_POSITIONS.map((p, i) => {
        const active = i === current
        // Each dot sits where the watermark will land: corners and edges, not the middle of its cell.
        const col = ["justify-start", "justify-center", "justify-end"][i % 3]
        const row = ["items-start", "items-center", "items-end"][Math.floor(i / 3)]
        return (
          <div key={p.value} className={cn("flex", col, row)}>
            <button
              ref={el => {
                refs.current[i] = el
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={t(p.labelKey)}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(p.value)}
              onKeyDown={e => onKey(e, i)}
              className="flex size-6 items-center justify-center rounded-full pointer-coarse:size-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "block rounded-full border-2 border-white shadow-e1 transition-all",
                  active ? "size-4 bg-accent" : "size-3 bg-black/40 hover:bg-black/60"
                )}
              />
            </button>
          </div>
        )
      })}
    </div>
  )
}
