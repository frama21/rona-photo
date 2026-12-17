import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import {
  ExportStorageError,
  memoryTileBacking,
  SourceTileCache
} from "../../../services/source-tile-cache.service"
import { SOURCE_TILE } from "../../../constants/export-profile.constants"
import type { TileBacking } from "../../../types/source-tile-cache.types"

/**
 * A 1-byte-per-pixel image whose value encodes its position, so any misplaced copy shows.
 * @param w - Width.
 * @param h - Height.
 * @returns The pixels.
 */
function pattern(w: number, h: number): Uint8Array {
  const px = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = (x * 7 + y * 13) & 255
  return px
}

describe("SourceTileCache", () => {
  const W = SOURCE_TILE * 2 + 37
  const H = SOURCE_TILE + 5
  const img = pattern(W, H)

  it("reads back any region exactly, across block edges", async () => {
    const cache = new SourceTileCache(W, H, 1, memoryTileBacking())
    await cache.writeImage(img)
    const rect = { x: SOURCE_TILE - 3, y: SOURCE_TILE - 2, width: SOURCE_TILE + 10, height: 6 }
    const got = await cache.readRegion(rect)
    for (let y = 0; y < rect.height; y++)
      for (let x = 0; x < rect.width; x++) expect(got[y * rect.width + x]).toBe(img[(rect.y + y) * W + rect.x + x])
  })

  it("clamps to the edge outside the image, like the GPU sampler", async () => {
    const cache = new SourceTileCache(W, H, 1, memoryTileBacking())
    await cache.writeImage(img)
    const got = await cache.readRegion({ x: -2, y: H - 1, width: 4, height: 3 })
    expect(Array.from(got)).toEqual([
      ...[0, 0, 0, 1].map(x => img[(H - 1) * W + x]),
      ...[0, 0, 0, 1].map(x => img[(H - 1) * W + x]),
      ...[0, 0, 0, 1].map(x => img[(H - 1) * W + x])
    ])
    const outside = await cache.readRegion({ x: W + 5, y: -4, width: 2, height: 2 })
    expect(Array.from(outside)).toEqual(new Array(4).fill(img[W - 1]))
  })

  it("stores fixed-size blocks and deletes them on dispose", async () => {
    const writes: number[] = []
    let disposed = 0
    const inner = memoryTileBacking()
    const spy: TileBacking = {
      kind: "memory",
      write: (i, b) => {
        writes.push(b.byteLength)
        return inner.write(i, b)
      },
      read: inner.read,
      dispose: async () => {
        disposed++
      }
    }
    let cleaned = 0
    const cache = new SourceTileCache(W, H, 4, spy, async () => {
      cleaned++
    })
    await cache.writeImage(new Uint8Array(W * H * 4))
    expect(writes).toHaveLength(cache.cols * cache.rows)
    expect(new Set(writes)).toEqual(new Set([SOURCE_TILE * SOURCE_TILE * 4]))
    await cache.dispose()
    expect([disposed, cleaned]).toEqual([1, 1])
  })

  it("surfaces quota failures as a storage error", async () => {
    const full: TileBacking = {
      kind: "opfs",
      write: async () => {
        throw new ExportStorageError(new DOMException("full", "QuotaExceededError"))
      },
      read: async () => undefined,
      dispose: async () => undefined
    }
    const cache = new SourceTileCache(8, 8, 4, full)
    await expect(cache.writeImage(new Uint8Array(256))).rejects.toBeInstanceOf(ExportStorageError)
  })
})

describe("opfsTileBacking", () => {
  it("writes and reads blocks at fixed offsets through a sync access handle", async () => {
    const { opfsTileBacking } = await import("../../../services/source-tile-cache.service")
    const file = new Uint8Array(64)
    let closed = false
    const handle = {
      write: (b: Uint8Array, { at }: { at: number }) => {
        file.set(b, at)
        return b.byteLength
      },
      read: (b: Uint8Array, { at }: { at: number }) => {
        b.set(file.subarray(at, at + b.byteLength))
        return b.byteLength
      },
      close: () => {
        closed = true
      }
    }
    const dir = {
      getFileHandle: async () => ({ createSyncAccessHandle: async () => handle })
    } as unknown as FileSystemDirectoryHandle
    const backing = (await opfsTileBacking(dir, 16))!
    await backing.write(2, new Uint8Array(16).fill(9))
    const into = new Uint8Array(16)
    await backing.read(2, into)
    expect(into.every(v => v === 9)).toBe(true)
    expect(file[31]).toBe(0)
    expect(file[32]).toBe(9)
    await backing.dispose()
    expect(closed).toBe(true)
  })

  it("is unavailable without sync access handles (main thread)", async () => {
    const { opfsTileBacking } = await import("../../../services/source-tile-cache.service")
    const dir = { getFileHandle: async () => ({}) } as unknown as FileSystemDirectoryHandle
    expect(await opfsTileBacking(dir, 16)).toBeNull()
  })
})

describe("openSourceTileCache", () => {
  const init = { jobId: "j", imageId: "i", width: 10, height: 10, bytesPerPixel: 4, memoryBudgetBytes: 0 }
  const open = async (over = {}) => {
    const { openSourceTileCache } = await import("../../../services/source-tile-cache.service")
    return openSourceTileCache({ ...init, ...over })
  }
  afterEach(() => unstubAllGlobals())

  it("uses OPFS under the job's folder and removes the photo's folder on dispose", async () => {
    const made: string[] = []
    const removeEntry = vi.fn(async () => undefined)
    const close = vi.fn()
    const dir = (): unknown => ({
      getDirectoryHandle: async (name: string) => (made.push(name), dir()),
      getFileHandle: async () => ({ createSyncAccessHandle: async () => ({ close }) }),
      removeEntry
    })
    stubGlobal("navigator", { storage: { getDirectory: async () => dir() } })
    const cache = await open()
    expect(cache.backing.kind).toBe("opfs")
    expect(made).toEqual([".export-tmp", "j", "i"])
    await cache.dispose()
    expect(close).toHaveBeenCalled()
    expect(removeEntry).toHaveBeenCalledWith("i", { recursive: true })
  })

  it("falls back to IndexedDB without OPFS", async () => {
    stubGlobal("navigator", {})
    stubGlobal("indexedDB", {})
    expect((await open()).backing.kind).toBe("idb")
  })

  it("uses memory only when the whole cache fits the budget", async () => {
    stubGlobal("navigator", {})
    stubGlobal("indexedDB", undefined)
    const block = SOURCE_TILE * SOURCE_TILE * 4
    expect((await open({ memoryBudgetBytes: block })).backing.kind).toBe("memory")
    await expect(open({ memoryBudgetBytes: block - 1 })).rejects.toBeInstanceOf(ExportStorageError)
  })
})
