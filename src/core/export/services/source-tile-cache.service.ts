import { SOURCE_TILE } from "@/core/export/constants/export-profile.constant"
import { EXPORT_TMP_DIR } from "@/core/storage/constants/export-scratch.constant"
import { idbFiles } from "@/core/storage/services/idb-client.service"
import { ExportStorageError } from "@/core/storage/services/export-storage-error.service"

export { ExportStorageError }
import type { PixelRect, SourceTileCacheInit, TileBacking } from "@/core/export/types/source-tile-cache.types"

/**
 * Runs a storage call, turning quota and "no storage" failures into {@link ExportStorageError}.
 * @param fn - The call.
 * @returns Its result.
 */
async function guarded<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    throw new ExportStorageError(err)
  }
}

/**
 * Block storage in one OPFS file through a synchronous access handle (workers only): block `i` sits at
 * `i × blockBytes`, so reads and writes never touch more than one block.
 * @param dir - The photo's scratch folder.
 * @param blockBytes - Bytes per block.
 * @returns The backing, or null when sync access handles are unavailable here.
 */
export async function opfsTileBacking(
  dir: FileSystemDirectoryHandle,
  blockBytes: number
): Promise<TileBacking | null> {
  const file = await dir.getFileHandle("source.bin", { create: true })
  const open = (
    file as FileSystemFileHandle & { createSyncAccessHandle?: () => Promise<FileSystemSyncAccessHandle> }
  ).createSyncAccessHandle
  if (typeof open !== "function") return null
  const handle = await open.call(file)
  return {
    kind: "opfs",
    write: (i, bytes) =>
      guarded(() => {
        if (handle.write(bytes, { at: i * blockBytes }) !== bytes.byteLength) throw new Error("short write")
      }),
    read: async (i, into) => {
      handle.read(into, { at: i * blockBytes })
    },
    dispose: async () => {
      handle.close()
    }
  }
}

/**
 * Block storage in IndexedDB, one Blob per block (the browser may keep Blobs on disk).
 * @param prefix - Key prefix unique to the photo.
 * @returns The backing.
 */
export function idbTileBacking(prefix: string): TileBacking {
  return {
    kind: "idb",
    write: (i, bytes) => guarded(() => idbFiles.write(`${prefix}/${i}`, new Blob([bytes.slice()]))),
    read: async (i, into) => {
      const blob = await idbFiles.read(`${prefix}/${i}`)
      if (blob instanceof Blob) into.set(new Uint8Array(await blob.arrayBuffer()))
    },
    dispose: () => idbFiles.deleteWithPrefix(`${prefix}/`)
  }
}

/**
 * Last-resort block storage in memory, for when neither OPFS nor IndexedDB works and the cache fits the budget.
 * @returns The backing.
 */
export function memoryTileBacking(): TileBacking {
  const blocks = new Map<number, Uint8Array>()
  return {
    kind: "memory",
    write: async (i, bytes) => {
      blocks.set(i, bytes.slice())
    },
    read: async (i, into) => {
      const b = blocks.get(i)
      if (b) into.set(b)
    },
    dispose: async () => {
      blocks.clear()
    }
  }
}

/**
 * Clamp-to-edge outside the image: replicates edge columns, then edge rows, of an assembled region in place.
 * @param out - The region's pixels.
 * @param rect - The region in source pixels.
 * @param bpp - Bytes per pixel.
 * @param inner - The part of the region inside the image, in source pixels.
 * @param inner.ix0 - Left.
 * @param inner.iy0 - Top.
 * @param inner.ix1 - Right (exclusive).
 * @param inner.iy1 - Bottom (exclusive).
 */
function replicateEdges(
  out: Uint8Array,
  rect: PixelRect,
  bpp: number,
  inner: { ix0: number; iy0: number; ix1: number; iy1: number }
): void {
  const { ix0, iy0, ix1, iy1 } = inner
  const rowBytes = rect.width * bpp
  const size = out.length
  const left = (ix0 - rect.x) * bpp
  const right = (ix1 - rect.x) * bpp
  for (let oy = iy0 - rect.y; oy < iy1 - rect.y; oy++) {
    const row = oy * rowBytes
    for (let x = 0; x < left; x += bpp) out.copyWithin(row + x, row + left, row + left + bpp)
    for (let x = right; x < rowBytes; x += bpp) out.copyWithin(row + x, row + right - bpp, row + right)
  }
  const top = (iy0 - rect.y) * rowBytes
  const bottom = (iy1 - rect.y) * rowBytes
  for (let r = 0; r < top; r += rowBytes) out.copyWithin(r, top, top + rowBytes)
  for (let r = bottom; r < size; r += rowBytes) out.copyWithin(r, bottom - rowBytes, bottom)
}

/**
 * The decoded source of one photo, stored as fixed-size blocks outside the JS heap, so rendering only ever holds the
 * few blocks a tile needs. Written once after decode, read many times, deleted as soon as the photo ends.
 */
export class SourceTileCache {
  readonly cols: number
  readonly rows: number
  readonly blockBytes: number
  private readonly block: Uint8Array
  private regionBuf = new Uint8Array(0)

  /**
   * @param width - Source width.
   * @param height - Source height.
   * @param bytesPerPixel - Bytes per pixel.
   * @param backing - Where blocks live.
   * @param onDispose - Extra cleanup (the scratch folder).
   */
  constructor(
    readonly width: number,
    readonly height: number,
    readonly bytesPerPixel: number,
    readonly backing: TileBacking,
    private readonly onDispose: () => Promise<void> = async () => undefined
  ) {
    this.cols = Math.ceil(width / SOURCE_TILE)
    this.rows = Math.ceil(height / SOURCE_TILE)
    this.blockBytes = SOURCE_TILE * SOURCE_TILE * bytesPerPixel
    this.block = new Uint8Array(this.blockBytes)
  }

  /**
   * Stores one strip of `SOURCE_TILE` full-width rows (fewer for the last strip), split into blocks. Lets a decoder
   * hand over rows as it goes, so the full image never has to exist at once.
   * @param strip - Strip index (0 = top).
   * @param rows - The strip's pixels, `width × bytesPerPixel` bytes per row.
   */
  async writeStrip(strip: number, rows: Uint8Array): Promise<void> {
    const rowBytes = this.width * this.bytesPerPixel
    const blockRow = SOURCE_TILE * this.bytesPerPixel
    const lines = Math.min(SOURCE_TILE, this.height - strip * SOURCE_TILE)
    for (let bx = 0; bx < this.cols; bx++) {
      this.block.fill(0)
      const x0 = bx * SOURCE_TILE * this.bytesPerPixel
      const len = Math.min(blockRow, rowBytes - x0)
      for (let y = 0; y < lines; y++)
        this.block.set(rows.subarray(y * rowBytes + x0, y * rowBytes + x0 + len), y * blockRow)
      await this.backing.write(strip * this.cols + bx, this.block)
    }
  }

  /**
   * Stores a whole decoded image strip by strip; the caller drops the buffer right after.
   * @param pixels - Top-down rows, `width × bytesPerPixel` bytes each.
   */
  async writeImage(pixels: Uint8Array): Promise<void> {
    const stripBytes = SOURCE_TILE * this.width * this.bytesPerPixel
    for (let s = 0; s < this.rows; s++)
      await this.writeStrip(s, pixels.subarray(s * stripBytes, (s + 1) * stripBytes))
  }

  /**
   * Assembles a source rectangle from the blocks it overlaps. Pixels outside the image repeat the nearest edge
   * pixel, matching the renderer's clamp-to-edge sampler. The returned view is reused by the next call.
   * @param rect - The rectangle in source pixels (may extend past the image).
   * @returns Its pixels, `rect.width × bytesPerPixel` bytes per row.
   */
  async readRegion(rect: PixelRect): Promise<Uint8Array> {
    const bpp = this.bytesPerPixel
    const rowBytes = rect.width * bpp
    const size = rect.height * rowBytes
    if (this.regionBuf.byteLength < size) this.regionBuf = new Uint8Array(size)
    const out = this.regionBuf.subarray(0, size)
    // The part of the rectangle inside the image, in source pixels.
    const ix0 = Math.max(0, rect.x)
    const iy0 = Math.max(0, rect.y)
    const ix1 = Math.min(this.width, rect.x + rect.width)
    const iy1 = Math.min(this.height, rect.y + rect.height)
    if (ix1 <= ix0 || iy1 <= iy0) {
      // Entirely outside: fill with the nearest image pixel.
      const px = await this.readRegion({
        x: Math.min(this.width - 1, Math.max(0, rect.x)),
        y: Math.min(this.height - 1, Math.max(0, rect.y)),
        width: 1,
        height: 1
      })
      const one = px.slice(0, bpp)
      for (let i = 0; i < size; i += bpp) out.set(one, i)
      return out
    }
    for (let by = Math.floor(iy0 / SOURCE_TILE); by * SOURCE_TILE < iy1; by++) {
      for (let bx = Math.floor(ix0 / SOURCE_TILE); bx * SOURCE_TILE < ix1; bx++) {
        await this.backing.read(by * this.cols + bx, this.block)
        const sx0 = Math.max(ix0, bx * SOURCE_TILE)
        const sx1 = Math.min(ix1, (bx + 1) * SOURCE_TILE)
        const sy0 = Math.max(iy0, by * SOURCE_TILE)
        const sy1 = Math.min(iy1, (by + 1) * SOURCE_TILE)
        const span = (sx1 - sx0) * bpp
        for (let sy = sy0; sy < sy1; sy++) {
          const src = ((sy - by * SOURCE_TILE) * SOURCE_TILE + (sx0 - bx * SOURCE_TILE)) * bpp
          out.set(this.block.subarray(src, src + span), (sy - rect.y) * rowBytes + (sx0 - rect.x) * bpp)
        }
      }
    }
    replicateEdges(out, rect, bpp, { ix0, iy0, ix1, iy1 })
    return out
  }

  /**
   * Overwrites a rectangle inside the image (read-modify-write of the blocks it touches). Used to bake retouch spots
   * into the cache one spot at a time.
   * @param rect - The rectangle; must lie inside the image.
   * @param pixels - Its pixels, `rect.width × bytesPerPixel` bytes per row.
   */
  async writeRegion(rect: PixelRect, pixels: Uint8Array): Promise<void> {
    const bpp = this.bytesPerPixel
    const rowBytes = rect.width * bpp
    const x1 = rect.x + rect.width
    const y1 = rect.y + rect.height
    for (let by = Math.floor(rect.y / SOURCE_TILE); by * SOURCE_TILE < y1; by++) {
      for (let bx = Math.floor(rect.x / SOURCE_TILE); bx * SOURCE_TILE < x1; bx++) {
        const index = by * this.cols + bx
        await this.backing.read(index, this.block)
        const sx0 = Math.max(rect.x, bx * SOURCE_TILE)
        const sx1 = Math.min(x1, (bx + 1) * SOURCE_TILE)
        const sy0 = Math.max(rect.y, by * SOURCE_TILE)
        const sy1 = Math.min(y1, (by + 1) * SOURCE_TILE)
        for (let sy = sy0; sy < sy1; sy++) {
          const src = (sy - rect.y) * rowBytes + (sx0 - rect.x) * bpp
          this.block.set(
            pixels.subarray(src, src + (sx1 - sx0) * bpp),
            ((sy - by * SOURCE_TILE) * SOURCE_TILE + (sx0 - bx * SOURCE_TILE)) * bpp
          )
        }
        await this.backing.write(index, this.block)
      }
    }
  }

  /** Closes the backing and deletes the photo's cache. Safe to call twice. */
  async dispose(): Promise<void> {
    await this.backing.dispose().catch(() => undefined)
    await this.onDispose().catch(() => undefined)
    this.regionBuf = new Uint8Array(0)
  }
}

/**
 * Opens the source tile cache for one photo: OPFS with a sync access handle (in the worker), else IndexedDB, else
 * memory when the whole cache fits the budget; otherwise throws {@link ExportStorageError}.
 * @param init - Job, photo, size and budget.
 * @returns The empty cache.
 */
export async function openSourceTileCache(init: SourceTileCacheInit): Promise<SourceTileCache> {
  const { width, height, bytesPerPixel } = init
  const blockBytes = SOURCE_TILE * SOURCE_TILE * bytesPerPixel
  try {
    const root = await navigator.storage.getDirectory()
    const tmp = await root.getDirectoryHandle(EXPORT_TMP_DIR, { create: true })
    const job = await tmp.getDirectoryHandle(init.jobId, { create: true })
    const dir = await job.getDirectoryHandle(init.imageId, { create: true })
    const backing = await opfsTileBacking(dir, blockBytes)
    if (backing)
      return new SourceTileCache(width, height, bytesPerPixel, backing, () =>
        job.removeEntry(init.imageId, { recursive: true })
      )
  } catch {
    // No OPFS here (Safari private browsing, old browsers): try IndexedDB.
  }
  if (typeof indexedDB !== "undefined")
    return new SourceTileCache(
      width,
      height,
      bytesPerPixel,
      idbTileBacking(`${EXPORT_TMP_DIR}/${init.jobId}/${init.imageId}`)
    )
  const total = Math.ceil(width / SOURCE_TILE) * Math.ceil(height / SOURCE_TILE) * blockBytes
  if (total <= init.memoryBudgetBytes)
    return new SourceTileCache(width, height, bytesPerPixel, memoryTileBacking())
  throw new ExportStorageError(new Error("no storage for the source cache"))
}
