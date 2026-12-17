import * as React from "react"

/** The scrolling row of look tiles on a phone (design system LookStrip): an edge that still hides tiles fades out. */
export function LookStrip({
  label,
  children
}: Readonly<{ label: string; children: React.ReactNode }>): React.JSX.Element {
  const ref = React.useRef<HTMLDivElement>(null)
  const [edges, setEdges] = React.useState({ start: false, end: false })
  const measure = React.useCallback(() => {
    const el = ref.current
    if (!el) return
    const start = el.scrollLeft > 1
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setEdges(prev => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])
  React.useEffect(() => {
    measure()
    const el = ref.current
    if (!el || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, children])
  // Only an edge that hides tiles fades (24 px); a ramp over a side with nothing hidden would dim the first tile.
  const startStops = edges.start ? "transparent, currentColor 24px" : "currentColor, currentColor"
  const endStops = edges.end ? "currentColor calc(100% - 24px), transparent" : "currentColor, currentColor"
  const mask = edges.start || edges.end ? `linear-gradient(to right, ${startStops}, ${endStops})` : undefined
  return (
    <div // NOSONAR: <fieldset> is not a reliable scroll/flex container (UA min-width, overflow quirks) for this tile strip
      ref={ref}
      role="group"
      aria-label={label}
      onScroll={measure}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      className={"no-scrollbar -mx-0.5 flex gap-2 overflow-x-auto p-0.5"}
    >
      {children}
    </div>
  )
}
