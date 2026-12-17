/** The rules of opening a project in core/project: what may be written, what is kept first, what reaches the app. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { openPlan, toLoadedProject } from "../../../helpers/project-open.helpers"
import { addRecent } from "../../../services/recent-projects.service"
import { renameStoredProject } from "../../../services/rename-stored.service"
import { keepDiskVersion } from "../../../services/db-watch.service"
import { keepForeignCopy, markMissingPhotos } from "../../../services/project-open.service"
import { writeSidecarFiles } from "../../../services/sidecar-write.service"
import { buildProjectDB } from "../../../../entities/project-db/helpers/build.helpers"
import { CURRENT_SCHEMA } from "../../../../entities/project-db/constants/migrate.constants"
import { FakeDir } from "../../../../../test/fake-dir"
import { makeImageRecord } from "../../../../../test/factories"
import type { ImageRecord } from "../../../../entities/image-record"

const kv = new Map<string, unknown>()
const writeProjectDB = vi.fn(async (..._a: unknown[]) => ({ backedUp: true }))
let stored: Record<string, unknown> | null = null
await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    readProjectDB: async () => stored,
    projectDBVersion: async () => "1:1",
    writeProjectDB: (...a: unknown[]) => writeProjectDB(...a)
  }
}))
await mockModule("@/core/storage/services/idb-client.service", () => ({
  idbKV: { get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => void kv.set(k, v) }
}))

const db = () =>
  buildProjectDB(
    {
      projectId: "p1",
      projectName: "Trip",
      projectCreatedAt: "c",
      projectSettings: { mode: "directory", previewResolution: 1920, writeSidecars: true },
      images: [{ ...makeImageRecord("a"), relativePath: "a.jpg" }],
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: [],
      keywordSets: [{ id: "k", name: "Travel", keywords: ["travel"] }],
      luts: ["h"],
      thumbSigs: { a: "s" }
    },
    "u"
  )!
const handle = (dir: FakeDir) => dir as unknown as FileSystemDirectoryHandle
const recent = (id: string) => ({ id, name: id, mode: "opfs" as const, imageCount: 0, lastOpenedAt: "x" })

beforeEach(() => {
  kv.clear()
  writeProjectDB.mockClear()
})

describe("openPlan", () => {
  it("opens read-only and unchanged when photos could not be read, or a newer build wrote it", () => {
    expect(openPlan(db(), 2)).toMatchObject({ readOnly: true })
    expect(openPlan({ ...db(), schemaVersion: CURRENT_SCHEMA + 1 }, 0)).toMatchObject({
      readOnly: true,
      upgraded: false
    })
    expect(openPlan(db(), 0)).toMatchObject({ readOnly: false, upgraded: false })
    expect(openPlan({ ...db(), schemaVersion: undefined }, 0).upgraded).toBe(true)
  })
})

describe("toLoadedProject", () => {
  it("hands out photos frozen all the way down, so the store takes them as they are", () => {
    const [image] = toLoadedProject(db()).images
    expect([image, image.editSettings.toneCurve.rgb, image.keywords].every(Object.isFrozen)).toBe(true)
  })

  it("carries every persisted part and fills in what an older build did not write", () => {
    const source = db()
    delete (source.images[0] as { history?: unknown }).history
    const project = toLoadedProject(source)
    expect([project.keywordSets, project.luts, project.thumbSigs, project.createdAt]).toEqual([
      source.keywordSets,
      ["h"],
      { a: "s" },
      "c"
    ])
    expect(project.images[0].history).toEqual([])
  })
})

describe("keepDiskVersion", () => {
  it("lets the disk version be written over only once it is kept, or when there is none", async () => {
    stored = { ...db() }
    const keep = vi.fn(async () => false)
    expect(await keepDiskVersion("p1", null, keep)).toBe(false)
    expect(keep).toHaveBeenCalledWith(stored)
    keep.mockResolvedValue(true)
    expect(await keepDiskVersion("p1", null, keep)).toBe(true)
    stored = null
    keep.mockClear()
    expect(await keepDiskVersion("p1", null, keep)).toBe(true)
    expect(keep).not.toHaveBeenCalled()
  })
})

describe("folder rules", () => {
  it("never overwrites the first copy of another device's database", async () => {
    const dir = new FakeDir("shoot")
    await keepForeignCopy(handle(dir), { n: 1 })
    await keepForeignCopy(handle(dir), { n: 2 })
    expect(await dir.text(".rona-db.json.foreign.bak")).toBe('{"n":1}')
  })

  it("flags photos gone from the folder, all of them without a folder, and seeds only a missing database", async () => {
    const source = db()
    await markMissingPhotos("p1", source, null, false)
    expect(source.images[0].missing).toBe(true)
    const dir = new FakeDir("shoot")
    dir.put("a.jpg", "x")
    await markMissingPhotos("p1", source, handle(dir), false)
    expect([source.images[0].missing, writeProjectDB.mock.calls.length]).toEqual([false, 1])
    dir.put(".rona-db.json", "{ damaged")
    await markMissingPhotos("p1", source, handle(dir), false)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("writes both sidecars next to the original", async () => {
    const dir = new FakeDir("shoot")
    const image = { ...makeImageRecord("a"), fileName: "a.jpg", relativePath: "a.jpg", rating: 4 as const }
    expect(await writeSidecarFiles(handle(dir), image, ".rona.json")).toBe(true)
    expect(JSON.parse((await dir.text("a.rona.json"))!)).toMatchObject({ app: "RONA", rating: 4 })
    expect(await dir.text("a.xmp")).toContain("xmpmeta")
  })
})

describe("sidecars when the XMP cannot be made", () => {
  it("still writes the RONA sidecar and reports it written", async () => {
    const dir = new FakeDir("shoot")
    // Settings without their groups: the XMP serializer throws, the RONA sidecar is plain JSON.
    const image = {
      ...makeImageRecord("a"),
      fileName: "a.jpg",
      relativePath: "a.jpg",
      editSettings: {} as ImageRecord["editSettings"]
    }
    expect(await writeSidecarFiles(handle(dir), image, ".rona.json")).toBe(true)
    expect(await dir.text("a.rona.json")).toContain('"app": "RONA"')
    expect(await dir.text("a.xmp")).toBeNull()
  })
})

describe("recent projects", () => {
  it("keeps the ten latest, newest first", async () => {
    for (let i = 0; i < 12; i++) await addRecent(recent(String(i)))
    await addRecent(recent("5"))
    const ids = (kv.get("recent-projects") as { id: string }[]).map(r => r.id)
    expect([ids.length, ids[0], new Set(ids).size]).toEqual([10, "5", 10])
  })

  it("renames a closed project, but never writes back one with unreadable photos", async () => {
    await addRecent(recent("p1"))
    stored = { ...db(), imagesMissing: 1 }
    expect(await renameStoredProject("p1", "New", null)).toBe(false)
    expect(writeProjectDB).not.toHaveBeenCalled()
    stored = { ...db() }
    expect(await renameStoredProject("p1", "New", null)).toBe(true)
    expect(writeProjectDB.mock.calls[0][1]).toMatchObject({ name: "New" })
    expect(kv.get("recent-projects")).toMatchObject([{ id: "p1", name: "New" }])
  })
})
