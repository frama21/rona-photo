import { ZOOM_TILE_BUDGET_BYTES } from "@/core/export/constants/zoom-tiles.constants"
import type { TileRect } from "@/core/render/types/tile.types"

/** One rendered tile held by the viewer. */
export interface ZoomTile {
  /** The frame width (output pixels) the tile was rendered for. */
  outputWidth: number
  rect: TileRect
  bitmap: ImageBitmap
}

/**
 * The viewer's tile store: a least-recently-used cache with a byte budget (RGBA8), tied to an epoch. A new epoch (the
 * render signature changed: any edit, a source swap) drops every tile, because none of them shows the current look.
 * Evicted and dropped bitmaps are closed.
 */
export class ZoomTileCache {
  private readonly tiles = new Map<string, ZoomTile>()
  private total = 0
  private epoch = ""

  /**
   * @param budgetBytes - Most bytes the tiles may take together.
   */
  constructor(private readonly budgetBytes = ZOOM_TILE_BUDGET_BYTES) {}

  /** @returns Bytes held now. */
  get bytes(): number {
    return this.total
  }

  /** @returns Tiles held now. */
  get size(): number {
    return this.tiles.size
  }

  /**
   * Moves to an epoch; a different one clears the cache.
   * @param epoch - The current render signature.
   * @returns True when tiles were dropped.
   */
  setEpoch(epoch: string): boolean {
    if (epoch === this.epoch) return false
    this.epoch = epoch
    const dropped = this.tiles.size > 0
    this.clear()
    return dropped
  }

  /**
   * Whether a tile is held (does not count as a use).
   * @param key - The tile key.
   * @returns True when held.
   */
  has(key: string): boolean {
    return this.tiles.has(key)
  }

  /**
   * Stores a tile, then evicts the least recently used ones until the budget holds (the new tile stays).
   * @param key - The tile key.
   * @param tile - The tile.
   */
  put(key: string, tile: ZoomTile): void {
    this.drop(key)
    this.tiles.set(key, tile)
    this.total += tileBytes(tile)
    for (const [k] of this.tiles) {
      if (this.total <= this.budgetBytes || k === key) break
      this.drop(k)
    }
  }

  /**
   * Marks tiles as used now, so they are evicted last.
   * @param keys - The keys of the tiles on screen.
   */
  touch(keys: Iterable<string>): void {
    for (const key of keys) {
      const tile = this.tiles.get(key)
      if (!tile) continue
      this.tiles.delete(key)
      this.tiles.set(key, tile)
    }
  }

  /** @returns The tiles, finest output scale last (so it paints on top of a stale, coarser one). */
  entries(): ZoomTile[] {
    return [...this.tiles.values()].sort((a, b) => a.outputWidth - b.outputWidth)
  }

  /** Drops every tile and closes its bitmap. */
  clear(): void {
    for (const key of [...this.tiles.keys()]) this.drop(key)
  }

  /**
   * Removes one tile.
   * @param key - The tile key.
   */
  private drop(key: string): void {
    const tile = this.tiles.get(key)
    if (!tile) return
    this.tiles.delete(key)
    this.total -= tileBytes(tile)
    tile.bitmap.close()
  }
}

/**
 * The memory a tile takes.
 * @param tile - The tile.
 * @returns RGBA8 bytes.
 */
function tileBytes(tile: ZoomTile): number {
  return tile.rect.width * tile.rect.height * 4
}
