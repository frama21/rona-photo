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

/**
 * Where a key moves focus in a grid of `count` cells and `columns` columns (SRS-LIB-004): arrows by cell (← and →
 * wrap to the previous/next row through the flat order, ↑ and ↓ keep the column and stop at the ends), PageUp/PageDown
 * by `pageRows` rows keeping the column, Home/End to the first/last cell. null for any other key.
 */
export function gridNavigate(
  index: number,
  key: string,
  { columns, count, pageRows }: { columns: number; count: number; pageRows: number }
): number | null {
  if (count <= 0 || columns <= 0) return null
  const last = count - 1
  const clampIndex = (i: number) => Math.min(last, Math.max(0, i))
  const column = index % columns
  const moveRows = (rows: number) => {
    const row = Math.floor(index / columns) + rows
    const lastRow = Math.floor(last / columns)
    if (row < 0) return 0 <= last ? column : index
    if (row > lastRow) return last // past the last row: the last cell, not a hole
    return clampIndex(row * columns + column)
  }
  switch (key) {
    case "ArrowLeft":
      return clampIndex(index - 1)
    case "ArrowRight":
      return clampIndex(index + 1)
    case "ArrowUp":
      return Math.floor(index / columns) === 0 ? index : moveRows(-1)
    case "ArrowDown":
      return Math.floor(index / columns) === Math.floor(last / columns) ? index : moveRows(1)
    case "PageUp":
      return moveRows(-Math.max(1, pageRows))
    case "PageDown":
      return moveRows(Math.max(1, pageRows))
    case "Home":
      return 0
    case "End":
      return last
    default:
      return null
  }
}
