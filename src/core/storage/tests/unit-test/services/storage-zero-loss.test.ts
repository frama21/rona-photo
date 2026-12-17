/** A project database on disk never loses photos silently: shards, index and backups stay consistent (Z2 to Z5). */
import "@/test/node-env"
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { FakeDir } from "../../../../../test/fake-dir"

const N = 1500 // three shards of 500
const photos = (tag: string) => Array.from({ length: N }, (_, i) => ({ id: `i${i}`, tag }))
const db = (images: unknown[], over: object = {}) => ({
  id: "p",
  name: "P",
  settings: { mode: "opfs" },
  images,
  ...over
})

let root: FakeDir
let storage: typeof import("../../../services").storage
type Read = { images: { id: string; tag: string }[]; imagesMissing?: number } | null

/** A fresh page: module caches are gone, the disk stays. */
async function reload() {
  resetModules()
  storage = (await import("../../../services")).storage
}
const read = () => storage.readProjectDB<NonNullable<Read>>("p") as Promise<Read>
const dir = () => root.dirs.get("p")!

beforeEach(async () => {
  root = new FakeDir()
  stubGlobal("navigator", { storage: { getDirectory: async () => root } })
  await reload()
})

describe("sharded database", () => {
  it("reads back exactly what was written", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    await reload()
    const back = await read()
    expect(back!.images).toEqual(photos("v1"))
    expect(back!.imagesMissing ?? 0).toBe(0)
  })

  it("Z2: a shard that cannot be read comes from its backup", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    await storage.writeProjectDB("p", db(photos("v2")))
    dir().files.delete("images-001.json")
    dir().put("images-001.json.bak", JSON.stringify(photos("v2").slice(500, 1000)))
    await reload()
    expect((await read())!.images).toEqual(photos("v2"))
  })

  it("Z2: with no usable copy the missing photos are counted, not skipped silently", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    dir().files.delete("images-001.json")
    await reload()
    const back = await read()
    expect(back!.images).toHaveLength(1000)
    expect(back!.imagesMissing).toBe(500)
  })

  it("Z3: a shard whose write failed is written again by the next save", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    root.hooks.beforeClose = name => {
      if (name === "images-001.json") throw new Error("disk full")
    }
    await expect(storage.writeProjectDB("p", db(photos("v2")))).rejects.toThrow("disk full")
    root.hooks.beforeClose = undefined
    await storage.writeProjectDB("p", db(photos("v2")))
    await reload()
    expect((await read())!.images).toEqual(photos("v2"))
  })

  it("a save serialises only the shards that hold a changed photo", async () => {
    const toJSON = vi.fn(function (this: { id: string; tag: string }) {
      return { id: this.id, tag: this.tag }
    })
    const frozen = (id: string, tag: string) => Object.freeze({ id, tag, toJSON })
    const first = photos("v1").map(p => frozen(p.id, p.tag))
    await storage.writeProjectDB("p", db(first))
    toJSON.mockClear()
    const second = first.map((p, i) => (i === 700 ? frozen("i700", "v2") : p))
    await storage.writeProjectDB("p", db(second))
    expect(toJSON).toHaveBeenCalledTimes(500)
    await reload()
    expect((await read())!.images).toEqual(photos("v1").map((p, i) => (i === 700 ? { ...p, tag: "v2" } : p)))
  })

  it("a photo changed in place is still written", async () => {
    const images = photos("v1")
    await storage.writeProjectDB("p", db(images))
    images[700].tag = "v2"
    await storage.writeProjectDB("p", db(images))
    await reload()
    expect((await read())!.images[700].tag).toBe("v2")
  })

  it("Z3: going back to the photos saved before a failed write writes them again", async () => {
    const v1 = photos("v1").map(p => Object.freeze(p))
    await storage.writeProjectDB("p", db(v1))
    root.hooks.beforeClose = name => {
      if (name !== "images-001.json") return
      dir().put(name, "[") // the file on disk is no longer the one saved before
      throw new Error("disk full")
    }
    await expect(storage.writeProjectDB("p", db(photos("v2")))).rejects.toThrow("disk full")
    root.hooks.beforeClose = undefined
    await storage.writeProjectDB("p", db(v1))
    await reload()
    expect((await read())!.images).toEqual(photos("v1"))
  })

  it("Z4: the index is written last, so a save cut in the middle reads back as the version before it", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    root.hooks.beforeClose = name => {
      if (name === "images-002.json") throw new Error("tab closed")
    }
    await storage.writeProjectDB("p", db(photos("v2"))).catch(() => undefined)
    root.hooks.beforeClose = undefined
    await reload()
    const back = await read()
    expect(new Set(back!.images.map(i => i.tag))).toEqual(new Set(["v1"]))
    expect(back!.images).toHaveLength(N)
  })

  it("Z4: several failed saves in a row still leave the last complete version readable", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    root.hooks.beforeClose = name => {
      if (name === "images-002.json") throw new Error("disk full")
    }
    for (const v of ["v2", "v3"]) await storage.writeProjectDB("p", db(photos(v))).catch(() => undefined)
    root.hooks.beforeClose = undefined
    await reload()
    expect(new Set((await read())!.images.map(i => i.tag))).toEqual(new Set(["v1"]))
  })

  it("opens a project saved before the index carried checksums", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    const index = JSON.parse((await dir().text("project-db.json"))!) as Record<string, unknown>
    delete index.imageChecksums
    delete index.imageCount
    dir().put("project-db.json", JSON.stringify(index))
    await reload()
    expect((await read())!.images).toEqual(photos("v1"))
  })

  it("keeps the format older builds read: the marker, the chunk count and one JSON array per shard", async () => {
    await storage.writeProjectDB("p", db(photos("v1")))
    const index = JSON.parse((await dir().text("project-db.json"))!) as Record<string, unknown>
    expect(index.imageChunks).toBe(3)
    expect(typeof index.images).toBe("string")
    expect(JSON.parse((await dir().text("images-001.json"))!)).toEqual(photos("v1").slice(500, 1000))
  })
})

describe("backups", () => {
  it("Z5: a missing main file is read from its backup", async () => {
    await storage.writeProjectDB("p", db([{ id: "a" }]))
    await storage.writeProjectDB("p", db([{ id: "a" }, { id: "b" }]))
    dir().files.delete("project-db.json")
    await reload()
    expect<unknown>((await read())!.images).toEqual([{ id: "a" }])
  })

  it.each(["opfs", "directory"])("Z5: a backup that could not be written is reported (%s)", async mode => {
    const folder = mode === "directory" ? new FakeDir("picked") : null
    const write = (images: unknown[]) =>
      storage.writeProjectDB("p", db(images, { settings: { mode } }), folder?.handle)
    expect(await write([{ id: "a" }])).toEqual({ backedUp: true })
    ;(folder ?? root).hooks.beforeClose = name => {
      if (name.endsWith(".bak")) throw new Error("denied")
    }
    expect(await write([{ id: "b" }])).toEqual({ backedUp: false })
  })
})
