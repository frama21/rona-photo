/**
 * v1.3.0 compatibility corpus (SRS-DAT-001/005, TC-105…113). Everything here must keep
 * passing unchanged through the whole revamp: it is the "do not break production data" contract.
 * Two oracles: committed file snapshots (bytes/state) and the FROZEN v1.3.0 hydrate (behaviour).
 */
import { expectFile } from "@/test/snapshot-file"
import { describe, it, expect, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"
import { createHash } from "node:crypto"
import { hydrateEditSettings as liveHydrate } from "@/core/entities/edit-settings"
import { hydrateMasks as liveMasks } from "@/core/entities/masks"
import { parsePresetFile, serializePresets } from "@/features/develop/components/presets"
import { parseXmpString } from "@/core/entities/xmp"
import { atomicWriteJSONInDirectory, readJSONFromDirectory } from "@/core/storage/helpers"
import { hydrateEditSettings as frozenSettings, hydrateMasks as frozenMasks } from "./frozen"
import { CURRENT_SCHEMA, migrateProjectDB } from "@/core/entities/project-db"
import * as C from "./corpus"
import { liveSettingsV130, POST_V130_RECORD_FIELDS } from "./additive"

// ---- in-memory stand-ins for browser storage (no OPFS/IndexedDB in jsdom) --------------------
const idbFiles = new Map<string, Blob | string>()
await mockModule("@/core/storage/services/idb-client.service", () => ({
  idbFiles: {
    write: async (k: string, v: Blob | string) => void idbFiles.set(k, v),
    read: async (k: string) => idbFiles.get(k),
    delete: async (k: string) => void idbFiles.delete(k),
    keysWithPrefix: async (p: string) => [...idbFiles.keys()].filter(k => k.startsWith(p)),
    deleteWithPrefix: async (p: string) =>
      [...idbFiles.keys()].filter(k => k.startsWith(p)).forEach(k => idbFiles.delete(k))
  },
  idbKV: { get: async () => undefined, set: async () => undefined, delete: async () => undefined }
}))

function mockDir() {
  const files = new Map<string, string>()
  return {
    _files: files,
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!opts?.create) throw new DOMException("not found", "NotFoundError")
        files.set(name, "")
      }
      return {
        getFile: async () => ({ text: async () => files.get(name) ?? "" }) as unknown as File,
        createWritable: async () => ({
          write: async (d: string) => void files.set(name, String(d)),
          close: async () => {}
        })
      }
    }
  } as unknown as FileSystemDirectoryHandle & { _files: Map<string, string> }
}

const liveSettings = liveSettingsV130

type Img = { editSettings: unknown }
/** What opening a project does to image settings (project-service.loadIntoStore). */
const hydrateAll = (db: { images: Img[] }, hydrate: (s: unknown) => unknown) =>
  db.images.map(i => ({ ...i, editSettings: hydrate(i.editSettings) }))

const FILE = ".rona-db.json"
const sha = (s: string) => createHash("sha256").update(s).digest("hex")

describe("single-file database (.rona-db.json)", () => {
  it("opens from the folder and matches the committed snapshot", async () => {
    const dir = mockDir()
    await atomicWriteJSONInDirectory(dir, FILE, C.makeDb(12))
    const db = await readJSONFromDirectory<{ images: Img[] }>(dir, FILE)
    expectFile(JSON.stringify(db, null, 1), `${import.meta.dir}/snapshots/db-single-12.json`)
  })

  it("recovers the previous copy from .bak when the main file is truncated", async () => {
    const dir = mockDir()
    await atomicWriteJSONInDirectory(dir, FILE, C.makeDb(2))
    await atomicWriteJSONInDirectory(dir, FILE, C.makeDb(3))
    dir._files.set(FILE, JSON.stringify(C.makeDb(3)).slice(0, 200))
    const back = await readJSONFromDirectory<{ images: unknown[] }>(dir, FILE)
    expect(back?.images).toHaveLength(2)
  })

  it("live hydrate equals frozen v1.3.0 hydrate for every image", () => {
    const db = C.makeDb(40) as unknown as { images: Img[] }
    expect(hydrateAll(db, liveSettings)).toEqual(hydrateAll(db, frozenSettings))
  })
})

describe("database written by an older build", () => {
  const db = C.makeLegacyDb() as unknown as { images: Img[] }

  it("fills missing fields, drops unknown ones, and never lets NaN through", async () => {
    const hydrated = hydrateAll(db, liveSettings) as Array<{ editSettings: Record<string, unknown> }>
    expect(hydrated[0].editSettings).not.toHaveProperty("removedLongAgo")
    expect(hydrated[0].editSettings.contrast).toBe(7)
    expect(Number.isFinite(hydrated[1].editSettings.exposure)).toBe(true)
    expect(hydrated[1].editSettings.highlights).toBe(0)
    expectFile(JSON.stringify(hydrated, null, 1), `${import.meta.dir}/snapshots/db-legacy-hydrated.json`)
  })

  it("matches the frozen hydrate", () => {
    expect(hydrateAll(db, liveSettings)).toEqual(hydrateAll(db, frozenSettings))
  })
})

describe("sharded database (OPFS/IndexedDB, > 1,000 images, 500 per chunk)", () => {
  beforeEach(() => idbFiles.clear())

  async function roundTrip(count: number) {
    const { storage } = await import("@/core/storage/services/storage.service")
    // Fresh project id per test: storage keeps a module-level chunk cache that would
    // otherwise skip re-writing chunks this test's cleared in-memory disk no longer has.
    const db = { ...C.makeDb(count, "opfs"), id: C.uidFor(count) } as { id: string; images: unknown[] }
    await storage.writeProjectDB(db.id, db)
    const keys = [...idbFiles.keys()].filter(k => /images-\d+\.json$/.test(k)).sort()
    const back = await storage.readProjectDB<{ images: unknown[] }>(db.id)
    return { db, keys, back }
  }

  it("1,000 images stay in one file", async () => {
    const { keys, back } = await roundTrip(1000)
    expect(keys).toHaveLength(0)
    expect(back?.images).toHaveLength(1000)
  })

  it("1,001 images are split 500/500/1 and read back identically", async () => {
    const { db, keys, back } = await roundTrip(1001)
    expect(keys.map(k => k.split("/").pop())).toEqual(["images-000.json", "images-001.json", "images-002.json"])
    expect(JSON.parse(idbFiles.get(keys[2]) as string)).toHaveLength(1)
    // v1.3.0 quirk (kept): the shard bookkeeping field `imageChunks` leaks into the loaded DB.
    expect(back).toEqual({ ...JSON.parse(JSON.stringify(db)), imageChunks: 3 })
    // Digest of the exact serialised bytes: a change to chunking or key order fails here.
    const index = JSON.parse(idbFiles.get(`${db.id}/project-db.json`) as string) as Record<string, unknown>
    // Added in 2.14, which older builds ignore: what vouches for the shards. Everything else keeps its bytes.
    expect(index.imageCount).toBe(1001)
    delete index.imageCount
    delete index.imageChecksums
    const meta = JSON.stringify(index)
    expectFile(
      JSON.stringify({ metaSha: sha(meta), chunkSha: keys.map(k => sha(idbFiles.get(k) as string)) }, null, 1),
      `${import.meta.dir}/snapshots/db-sharded-1001.digest.json`
    )
  })

  it("shrinking below the threshold removes the stale chunks", async () => {
    const { storage } = await import("@/core/storage/services/storage.service")
    const big = { ...C.makeDb(1200, "opfs"), id: C.uidFor(1200) } as { id: string }
    await storage.writeProjectDB(big.id, big)
    await storage.writeProjectDB(big.id, { ...C.makeDb(10, "opfs"), id: big.id })
    expect([...idbFiles.keys()].filter(k => /images-\d+\.json$/.test(k))).toHaveLength(0)
  })
})

describe("sidecars", () => {
  const rona = JSON.parse(C.RONA_SIDECAR) as { editSettings: unknown; masks: unknown[] }

  it(".rona.json masks: unknown kinds dropped, live equals frozen", () => {
    let a = 0
    let b = 0
    const live = liveMasks(rona.masks, () => `m${a++}`)
    const frozen = frozenMasks(rona.masks, () => `m${b++}`)
    expect(live).toHaveLength(1)
    expect(live).toEqual(frozen)
  })

  it(".rona.json settings: live equals frozen", () => {
    expect(liveSettings(rona.editSettings)).toEqual(frozenSettings(rona.editSettings))
  })

  it(".xmp (camera-raw crs:*) parses to the committed snapshot and hydrates like v1.3.0", async () => {
    const parsed = parseXmpString(C.XMP_SIDECAR)
    expect(parsed.rating).toBe(3)
    expect(parsed.label).toBe("Blue")
    expect(liveSettings(parsed.settings)).toEqual(frozenSettings(parsed.settings))
    expectFile(JSON.stringify(parsed, null, 1), `${import.meta.dir}/snapshots/xmp-parsed.json`)
  })
})

describe("presets and export presets", () => {
  it("preset file round-trips (wrapper, bare array, single object)", () => {
    const wrapped = parsePresetFile(serializePresets(C.PRESETS as never))
    expect(wrapped.map(p => p.name)).toEqual(["Warm Portrait", "Punchy"])
    expect(parsePresetFile(JSON.stringify(C.PRESETS))).toHaveLength(2)
    expect(parsePresetFile(JSON.stringify(C.PRESETS[0]))).toHaveLength(1)
    expect(wrapped.every(p => p.category === "user")).toBe(true)
  })

  it("export presets from an old build (no bitDepth / watermark.kind) are stored verbatim", () => {
    const legacy = C.EXPORT_PRESETS[1].settings as Record<string, unknown>
    expect(legacy).not.toHaveProperty("bitDepth")
    expect((C.makeDb(1).exportPresets as unknown[])[1]).toEqual(C.EXPORT_PRESETS[1])
  })
})

describe("localStorage (rona-store)", () => {
  async function openWith(value: unknown) {
    resetModules()
    localStorage.clear()
    if (value) localStorage.setItem("rona-store", JSON.stringify(value))
    const { useAppStore } = await import("@/app/stores")
    return useAppStore.getState()
  }

  it("v1.3.0 preferences load untouched", async () => {
    const s = await openWith(C.LOCAL_STORAGE.current)
    expect(s.ui.theme).toBe("light")
    // v1.3.0 stored "amber"; v2 has no amber accent, so it loads as the default, ember since ADR-0035 (SRS-DSN-005,
    // deliberate change).
    expect(s.ui.accentColor).toBe("ember")
    // "Interface density" was removed: the v1.3.0 value is dropped on load, not restored.
    expect("density" in s.ui).toBe(false)
    expect(s.ui.gpuBackend).toBe("webgl2")
    expect(s.ui.openPanels).toEqual(["light", "color"])
    expect<unknown>(s.ui.shortcutOverrides).toEqual({ "rating-1": "1" })
    expect<unknown>(s.catalog.gridThumbSize).toBe("lg")
  })

  it("retired 'system' theme loads as dark (v1.3.0 behaviour; SRS-DSN-002 will change it)", async () => {
    const s = await openWith(C.LOCAL_STORAGE.retiredSystemTheme)
    expect(s.ui.theme).toBe("dark")
    // "violet" was retired with the suite picker (ADR-0039), so it loads as the default.
    expect(s.ui.accentColor).toBe("ember")
  })

  it("empty storage yields shipped defaults", async () => {
    const s = await openWith(null)
    expect([s.ui.theme, s.ui.accentColor]).toEqual(["dark", "ember"])
  })
})

describe("settings fields added after v1.3.0 (rollback guarantee)", () => {
  it("v1.3.0 ignores them and hydrates every other field exactly as before", () => {
    const base = (C.makeDb(3) as unknown as { images: { editSettings: Record<string, unknown> }[] }).images[1]
    const withNew = { ...base.editSettings, cameraProfile: { id: "rona-neutral", amount: 150 } }
    expect(frozenSettings(withNew)).toEqual(frozenSettings(base.editSettings))
    expect(liveSettings(withNew)).toEqual(frozenSettings(withNew))
    expect((liveHydrate(withNew) as { cameraProfile: unknown }).cameraProfile).toEqual({
      id: "rona-neutral",
      amount: 150
    })
  })

  it("the tone curve (ADR-0052) is ignored by v1.3.0 and kept by the live hydrate", () => {
    const base = (C.makeDb(3) as unknown as { images: { editSettings: Record<string, unknown> }[] }).images[1]
    const curve = {
      rgb: [
        [0, 0],
        [0.5, 0.6],
        [1, 1]
      ],
      lights: -20
    }
    const withNew = { ...base.editSettings, toneCurve: curve }
    expect(frozenSettings(withNew)).toEqual(frozenSettings(base.editSettings))
    expect(liveSettings(withNew)).toEqual(frozenSettings(withNew))
    const live = (liveHydrate(withNew) as { toneCurve: { rgb: unknown; lights: number; red: unknown } }).toneCurve
    expect(live.rgb).toEqual(curve.rgb)
    expect(live.lights).toBe(-20)
    expect(live.red).toEqual([
      [0, 0],
      [1, 1]
    ])
  })
})

describe("record fields added after v1.3.0 (rollback guarantee)", () => {
  it("leave what v1.3.0 hydrates unchanged and survive a round trip through JSON", () => {
    const images = (C.makeDb(3) as unknown as { images: Img[] }).images
    const withNew = images.map(i => ({ ...i, ...Object.fromEntries(POST_V130_RECORD_FIELDS.map(f => [f, true])) }))
    expect(hydrateAll({ images: withNew }, frozenSettings).map(i => i.editSettings)).toEqual(
      hydrateAll({ images }, frozenSettings).map(i => i.editSettings)
    )
    expect(JSON.parse(JSON.stringify(withNew))).toEqual(withNew)
  })
})

describe("colorGrading.global (the Global wheel)", () => {
  it("is ignored by v1.3.0, kept by the live hydrate, and filled when an older copy lacks it", () => {
    const base = (C.makeDb(3) as unknown as { images: { editSettings: Record<string, unknown> }[] }).images[1]
    const grading = (base.editSettings.colorGrading ?? {}) as Record<string, unknown>
    const withNew = { ...base.editSettings, colorGrading: { ...grading, global: { hue: 40, sat: 30, lum: -10 } } }
    expect(frozenSettings(withNew)).toEqual(frozenSettings(base.editSettings))
    expect(liveSettings(withNew)).toEqual(frozenSettings(withNew))
    const live = liveHydrate(withNew) as { colorGrading: { global: unknown } }
    expect(live.colorGrading.global).toEqual({ hue: 40, sat: 30, lum: -10 })
    const old = liveHydrate(base.editSettings) as { colorGrading: { global: unknown } }
    expect(old.colorGrading.global).toEqual({ hue: 0, sat: 0, lum: 0 })
  })
})

describe("database written by v2 (rollback guarantee, SRS-DAT-005)", () => {
  it("a migrated v2 database still holds every v1 field and the frozen v1.3.0 hydrate opens it identically", () => {
    const v1 = C.makeDb(40) as unknown as { images: Img[] }
    const r = migrateProjectDB(v1 as never)
    if (r.status !== "ok") throw new Error("unreachable")
    expect((r.db as { schemaVersion?: number }).schemaVersion).toBe(CURRENT_SCHEMA)
    // Additive only: dropping the new field yields exactly the v1 database.
    const rest: Record<string, unknown> = { ...(r.db as unknown as Record<string, unknown>) }
    delete rest.schemaVersion
    expect(rest).toEqual(v1)
    // v1.3.0 code ignores the unknown field and hydrates the same state.
    expect(hydrateAll(r.db as never, frozenSettings)).toEqual(hydrateAll(v1, liveSettings))
  })
})
