/** Responsive column layout of the library grid (SRS-LIB-001): pure. Rows of this layout are virtualised by `virtual-list`. */

export interface GridLayoutInput {
  /** Width of the scroll container in px (0 before it is measured). */
  width: number
  /** Horizontal padding on each side and the gap between cells, in px. */
  padding: number
  gap: number
  /** Desired cell width; the real width stretches so columns fill the row exactly. */
  targetCellWidth: number
  minColumns: number
  /** Height added below each square cell (metadata strip), in px. */
  metaHeight: number
  count: number
}

export interface GridLayout {
  columns: number
  cellWidth: number
  /** Height of one row's cells (without the gap). */
  rowHeight: number
  rowCount: number
}

export function computeGridLayout(i: GridLayoutInput): GridLayout {
  const usable = Math.max(0, i.width - i.padding * 2)
  const columns = Math.max(i.minColumns, Math.floor(usable / Math.max(1, i.targetCellWidth)))
  const cellWidth = (usable - i.gap * (columns - 1)) / columns
  return {
    columns,
    cellWidth,
    rowHeight: cellWidth + i.metaHeight,
    rowCount: Math.ceil(i.count / columns)
  }
}
