import { useEffect, useRef } from "react"
import { useAppStore } from "@/app/stores"
import { useHistogram } from "../../../pipeline"
import { draw } from "../helpers/histogram-widget.helper"

/**
 * Mobile Develop: a small transparent histogram over the top-left of the photo (below the floating navbar). Purely a
 * read-out: it takes no touches (pinch and pan go to the photo) and is hidden from assistive tech, which has the full
 * histogram with its text summary in the Info dialog, where it is also switched on and off.
 */
export function MobileHistogramOverlay(): React.JSX.Element | null {
  const on = useAppStore(s => s.ui.mobileHistogram)
  const data = useHistogram()
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !data) return
    draw(canvas, data)
    const observer = new ResizeObserver(() => draw(canvas, data))
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [data, on])

  if (!on || !data) return null
  return (
    // A translucent black plate keeps the curves readable over any photo while the photo still shows through it.
    <div
      aria-hidden="true"
      className="animate-fade-in pointer-events-none absolute left-3 top-[calc(3.5rem+env(safe-area-inset-top)+0.25rem)] z-20 rounded-md bg-black/45 p-1 backdrop-blur-[2px] md:hidden"
    >
      <canvas ref={canvasRef} className="block h-10 w-24" />
    </div>
  )
}
