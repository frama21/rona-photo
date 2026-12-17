import type { ZoomTilesView } from "../types"

/**
 * The full-resolution tiles drawn over the normal canvas while zoomed in (ADR-0051). It covers only the visible part of
 * the frame, takes no pointer events, and fades in when the tiles of the current edit are ready; the normal render
 * underneath is what shows until then.
 * @param props - The overlay canvas, its box and whether it is shown.
 * @returns The overlay.
 */
export function ZoomTilesOverlay({ overlayRef, box, shown }: Readonly<ZoomTilesView>) {
  return (
    <canvas // NOSONAR: a canvas is not focusable (no tabindex, no content); it is a decorative overlay, so aria-hidden is right
      ref={overlayRef}
      aria-hidden="true"
      className="pointer-events-none absolute max-w-none transition-opacity duration-(--dur-base) motion-reduce:transition-none"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height, opacity: shown ? 1 : 0 }}
    />
  )
}
