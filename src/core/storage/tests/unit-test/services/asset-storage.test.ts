/** The binary assets on both backends: what lands on disk, what is deleted, and which object URLs stay alive. */
import "@/test/node-env"
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { FakeDir } from "../../../../../test/fake-dir"
import { keys, wipeIdb } from "../../../../../test/fake-idb"

await mockModule("idb-keyval", () => import("../../../../../test/fake-idb"))
await mockModule("@/core/storage/constants", async original => ({
  ...original,
  MAX_URL_CACHE: 3
}))

let root: FakeDir
let assets: typeof import("../../../services/asset-storage.service").assetStorage
let created: string[]
let blobs: Blob[]
const revoked: string[] = []

/** Every stored path, on whichever backend. */
async function stored(backend: string): Promise<string[]> {
  if (backend === "idb") return ((await keys("rona-files/files")) as string[]).sort()
  const walk = (dir: FakeDir, prefix: string): string[] => [
    ...[...dir.files.keys()].map(n => prefix + n),
    ...[...dir.dirs].flatMap(([n, d]) => walk(d, `${prefix}${n}/`))
  ]
  return walk(root, "").sort()
}

afterEach(() => {
  vi.restoreAllMocks()
  unstubAllGlobals()
})

describe.each(["opfs", "idb"])("assetStorage on %s", backend => {
  beforeEach(async () => {
    resetModules()
    wipeIdb()
    root = new FakeDir()
    stubGlobal("navigator", backend === "opfs" ? { storage: { getDirectory: async () => root } } : {})
    created = []
    blobs = []
    revoked.length = 0
    // A browser takes no path as a file name; the shared fake takes any.
    const getFileHandle = FakeDir.prototype.getFileHandle
    vi.spyOn(FakeDir.prototype, "getFileHandle").mockImplementation(async function (this: FakeDir, name, o) {
      if (name.includes("/")) throw new TypeError(`Name is not allowed: ${name}`)
      return getFileHandle.call(this, name, o)
    })
    vi.spyOn(URL, "createObjectURL").mockImplementation(blob => {
      blobs.push(blob as Blob)
      created.push(`blob:${created.length}`)
      return created.at(-1)!
    })
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(url => void revoked.push(url))
    assets = (await import("../../../services/asset-storage.service")).assetStorage
  })

  const put = (name: string, body = name, size: "sm" | "preview" | undefined = "sm") =>
    assets.writeAsset("p", size === "preview" ? "previews" : "thumbnails", name, new Blob([body]), size)
  const url = (name: string) => assets.assetUrl("p", "thumbnails", name, "sm")

  it("reads back what was written, with and without a size folder, and null for what is not there", async () => {
    await put("a.jpg", "small")
    await assets.writeAsset("p", "originals", "a.cr3", new Blob(["raw"]))
    expect(await (await assets.readAsset("p", "thumbnails", "a.jpg", "sm"))!.text()).toBe("small")
    expect(await (await assets.readAsset("p", "originals", "a.cr3"))!.text()).toBe("raw")
    expect(await assets.readAsset("p", "thumbnails", "b.jpg", "sm")).toBeNull()
    expect(await stored(backend)).toEqual(["p/originals/a.cr3", "p/thumbnails/sm/a.jpg"])
  })

  it("hands out one URL per asset, also to callers that ask at the same time, and none for a missing one", async () => {
    await put("a.jpg")
    expect(await Promise.all([url("a.jpg"), url("a.jpg")])).toEqual(["blob:0", "blob:0"])
    expect(await url("a.jpg")).toBe("blob:0")
    expect(await url("none.jpg")).toBeNull()
    expect(created).toEqual(["blob:0"])
  })

  it("a lookup that outlives releaseUrls shares the URL of the one started after it", async () => {
    await put("a.jpg")
    const first = url("a.jpg")
    assets.releaseUrls()
    const second = url("a.jpg")
    expect(await first).toBe(await second)
    expect(created).toHaveLength(1)
  })

  it("keeps a photo from a subfolder in that folder, and finds it there again", async () => {
    await assets.writeAsset("p", "originals", "day/1/a.jpg", new Blob(["raw"]))
    expect(await (await assets.readAsset("p", "originals", "day/1/a.jpg"))!.text()).toBe("raw")
    expect(await stored(backend)).toEqual(["p/originals/day/1/a.jpg"])
    expect(await assets.assetUrl("p", "originals", "day/1/a.jpg")).toBe("blob:0")
    await assets.deleteAsset("p", "originals", "day/1/a.jpg")
    expect(revoked).toEqual(["blob:0"])
    expect(await stored(backend)).toEqual([])
  })

  it("does not keep the old pixels when a write overtakes a lookup", async () => {
    await put("a.jpg", "v1")
    const read = assets.readAsset.bind(assets)
    let release!: () => void
    const held = new Promise<void>(resolve => (release = resolve))
    vi.spyOn(assets, "readAsset").mockImplementationOnce(async (...args) => {
      const old = await read(...args)
      await held
      return old
    })
    const first = url("a.jpg")
    await put("a.jpg", "v2")
    const second = url("a.jpg")
    release()
    const urls = [await first, await second, await url("a.jpg")]
    expect(new Set(urls).size).toBe(1)
    expect(await blobs[created.indexOf(urls[0]!)].text()).toBe("v2")
  })

  it("revokes the least recently used URL once the cache is full", async () => {
    for (const n of ["a", "b", "c", "d"]) await put(n)
    await url("a")
    await url("b")
    await url("c")
    await url("a") // used again: b is now the oldest
    await url("d")
    expect(revoked).toEqual(["blob:1"])
    expect(await url("a")).toBe("blob:0")
  })

  it("rewriting, revoking and releasing revoke the URLs, and the next lookup mints a new one", async () => {
    await put("a.jpg", "v1")
    await url("a.jpg")
    await put("a.jpg", "v2")
    expect(revoked).toEqual(["blob:0"])
    expect(await url("a.jpg")).toBe("blob:1")
    assets.revokeAsset("p", "thumbnails", "a.jpg", "sm")
    assets.revokeAsset("p", "thumbnails", "a.jpg", "sm") // nothing left to revoke
    expect(revoked).toEqual(["blob:0", "blob:1"])
    expect(await url("a.jpg")).toBe("blob:2")
    assets.releaseUrls()
    expect(revoked).toEqual(["blob:0", "blob:1", "blob:2"])
  })

  it("tells whoever watches an asset when it is written, after the old URL is gone, until they stop watching", async () => {
    const seen: Array<Promise<string | null>> = []
    const other = vi.fn()
    const unwatch = assets.watchAsset("p", "thumbnails", "a.jpg", "sm", () => void seen.push(url("a.jpg")))
    const unwatchOther = assets.watchAsset("p", "thumbnails", "a.jpg", "sm", other)
    assets.watchAsset("p", "thumbnails", "a.jpg", "md", () => seen.push(Promise.resolve("wrong size")))
    expect(await url("a.jpg")).toBeNull()
    await put("a.jpg", "v1")
    await seen[0]
    await put("a.jpg", "v2")
    expect(await Promise.all(seen)).toEqual(["blob:0", "blob:1"])
    unwatch()
    await put("a.jpg", "v3")
    expect(seen).toHaveLength(2)
    expect(other).toHaveBeenCalledTimes(3)
    unwatchOther()
    unwatchOther() // a second time does nothing
    await put("a.jpg", "v4")
    expect(other).toHaveBeenCalledTimes(3)
  })

  it("lists the watched files of a project and kind, first watched first, once whatever the sizes", () => {
    const watch = (project: string, kind: "thumbnails" | "previews", name: string, size: "sm" | "md") =>
      assets.watchAsset(project, kind, name, size, () => undefined)
    const stop = [
      watch("p", "thumbnails", "b.jpg", "sm"),
      watch("p", "thumbnails", "a.jpg", "md"),
      watch("p", "thumbnails", "b.jpg", "md")
    ]
    watch("other", "thumbnails", "c.jpg", "sm")
    watch("p", "previews", "d.jpg", "sm")
    expect(assets.watchedAssets("p", "thumbnails")).toEqual(["b.jpg", "a.jpg"])
    stop[0]()
    expect(assets.watchedAssets("p", "thumbnails")).toEqual(["a.jpg", "b.jpg"])
    stop[1]()
    stop[2]()
    expect(assets.watchedAssets("p", "thumbnails")).toEqual([])
  })

  it("deleteAssetsFor removes every size, the named generations and the RAW previews of that photo only", async () => {
    for (const size of ["sm", "md", "lg"] as const)
      for (const name of ["a.jpg", "a-g1.jpg", "b.jpg"])
        await assets.writeAsset("p", "thumbnails", name, new Blob([name]), size)
    for (const name of ["a.jpg", "a-demosaic.jpg", "a-pv2.jpg", "a-pv2.lin", "b.jpg"])
      await put(name, name, "preview")
    await url("a.jpg")
    await assets.deleteAssetsFor("p", "a", ["a-g1.jpg"])
    expect(revoked).toEqual(["blob:0"])
    expect(await stored(backend)).toEqual([
      "p/previews/preview/b.jpg",
      "p/thumbnails/lg/b.jpg",
      "p/thumbnails/md/b.jpg",
      "p/thumbnails/sm/b.jpg"
    ])
    await expect(assets.deleteAssetsFor("p", "a")).resolves.toBeUndefined() // nothing left is not an error
  })

  it("deletes one asset, one thumbnail generation and one nested original", async () => {
    for (const size of ["sm", "md", "lg"] as const)
      for (const name of ["old.jpg", "new.jpg"])
        await assets.writeAsset("p", "thumbnails", name, new Blob([name]), size)
    await assets.writeAsset("p", "originals", "day/1/a.cr3", new Blob(["raw"]))
    await assets.writeAsset("p", "originals", "a.cr3", new Blob(["raw"]))
    await assets.deleteThumbGeneration("p", "old.jpg")
    await assets.deleteAsset("p", "thumbnails", "new.jpg", "md")
    await assets.deleteAsset("p", "thumbnails", "new.jpg", "md")
    await assets.deleteOriginal("p", "day/1/a.cr3")
    expect(await stored(backend)).toEqual([
      "p/originals/a.cr3",
      "p/thumbnails/lg/new.jpg",
      "p/thumbnails/sm/new.jpg"
    ])
  })
})
