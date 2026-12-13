import type { RefObject } from "react"

export interface ViewerGeometry {
  outW: number
  outH: number
  hasOutput: boolean
  displayScale: number
  /** On-screen size of the rendered (cropped) output. */
  dispW: number
  dispH: number
  /** Size of the viewer stage (the visible window onto the frame). */
  containerW: number
  containerH: number
  /** On-screen size of the FULL uncropped frame (overlays that map full-image coordinates). */
  fullDispW: number
  fullDispH: number
  /** Latest scale metrics for native/gesture handlers that must not close over stale render values. */
  viewRef: RefObject<{ displayScale: number; fit: number }>
  dispRef: RefObject<{ dispW: number; dispH: number }>
  /** Pointer client coords → full-image normalized coords (crop-aware). */
  toImage: (clientX: number, clientY: number) => { x: number; y: number }
  /** Full-image normalized coords → display px inside the canvas box. */
  toDisplay: (p: { x: number; y: number }) => { x: number; y: number }
  zoomAround: (newScale: number, clientX: number, clientY: number) => void
  toggleFit100: (clientX: number, clientY: number) => void
}
