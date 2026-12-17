import type { RefObject } from "react"
import type { classifyGridChange } from "@/shared/helpers"

/** What the grid hands to `useGridChangeAnimation`. */
export interface GridAnimationParams {
  /** The scroll container; removed photos fade out inside it, so it must be positioned (`relative`). */
  scrollRef: RefObject<HTMLDivElement | null>
  gridRef: RefObject<HTMLDivElement | null>
  /** The virtual rows currently rendered. */
  rows: { index: number }[]
  visibleIds: string[]
  columns: number
  colWidth: number
  rowHeight: number
}

/** The grid as of the last render, to compare the next one with. */
export interface GridSnapshot {
  cells: Map<string, number>
  nodes: Map<string, HTMLElement>
  layout: string
  scrollTop: number
  visibleIds: string[]
}

/** What `classifyGridChange` found between two renders of the grid. */
export type GridChange = ReturnType<typeof classifyGridChange>

/** Maps a list position to its place (left and top, in px) in the grid. */
export type GridPlace = (index: number) => { x: number; y: number }

/** Options of the Web Animations calls of a grid change. */
export interface GridAnimateOptions {
  duration: number
  easing: string
  fill: "backwards"
}
