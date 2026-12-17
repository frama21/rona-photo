import "@/test/node-env"
import { beforeEach, describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { idbTileBacking, opfsTileBacking } from "../../../services/tile-backing.service"
import { wipeIdb } from "../../../../../test/fake-idb"

await mockModule("idb-keyval", () => import("../../../../../test/fake-idb"))

/** A folder whose file has a sync access handle that behaves as given. */
const dirWith = (handle: Record<string, unknown>) =>
  ({
    getFileHandle: async () => ({ createSyncAccessHandle: async () => handle })
  }) as unknown as FileSystemDirectoryHandle

beforeEach(wipeIdb)

describe("opfsTileBacking", () => {
  it.each([
    ["a short write", () => 3],
    [
      "a full disk",
      () => {
        throw new DOMException("full", "QuotaExceededError")
      }
    ]
  ])("turns %s into a storage error", async (_name, write) => {
    const backing = (await opfsTileBacking(dirWith({ write }), 4))!
    await expect(backing.write(0, new Uint8Array(4))).rejects.toHaveProperty("name", "ExportStorageError")
  })
})

describe("idbTileBacking", () => {
  it("round-trips blocks under its prefix and deletes only its own", async () => {
    const mine = idbTileBacking("tmp/job/a")
    const other = idbTileBacking("tmp/job/ab")
    const block = new Uint8Array([1, 2, 3, 4])
    await mine.write(5, block)
    block.fill(9) // the caller reuses its block
    await other.write(5, block)
    const into = new Uint8Array(4)
    await mine.read(5, into)
    expect(Array.from(into)).toEqual([1, 2, 3, 4])
    await mine.dispose()
    const gone = new Uint8Array(4)
    await mine.read(5, gone)
    expect(Array.from(gone)).toEqual([0, 0, 0, 0])
    await other.read(5, gone)
    expect(Array.from(gone)).toEqual([9, 9, 9, 9])
  })
})
