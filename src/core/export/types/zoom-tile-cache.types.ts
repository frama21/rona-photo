import type { TileRect } from "@/core/render/types"

/** One rendered tile held by the viewer. */
export interface ZoomTile {
  /** The frame width (output pixels) the tile was rendered for. */
  outputWidth: number
  rect: TileRect
  bitmap: ImageBitmap
}
