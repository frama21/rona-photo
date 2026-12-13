import type { ImageRecord } from "@/shared/entities/image-record/index"
import type { ThumbSizeSetting } from "@/app/stores/index"

export interface GridItemProps {
  image: ImageRecord
  /** Ids of all images currently visible in the grid, for shift-range select. */
  visibleIds: string[]
  thumbSize: ThumbSizeSetting
  /** When set, cells are draggable to reorder photos within this collection. */
  reorderCollectionId?: string | null
  /** 1-based column within the row, for grid semantics (SRS-LIB-004). */
  colIndex: number
  /** The one cell in the tab order (roving tabindex); the arrow keys move it. */
  tabbable: boolean
  onFocusCell: (id: string) => void
  /** App-wide mobile breakpoint, threaded from `ImageGrid` (avoids one `matchMedia` listener per cell). */
  isDesktop: boolean
}
