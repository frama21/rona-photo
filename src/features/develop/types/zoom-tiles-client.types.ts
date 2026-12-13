import type { TileRect } from "@/core/render/types/tile.types"

/** A request waiting for the zoom worker. */
export interface ZoomWaiter {
  /** Called with the final message of the request. */
  resolve: (msg: unknown) => void
  /** Called with each tile of a tiles request. */
  onTile?: (rect: TileRect, bitmap: ImageBitmap) => void
}
