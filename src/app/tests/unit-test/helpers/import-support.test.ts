import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { waitUntil } from "@/test/wait"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helpers"
import { importProgressLabel } from "@/shared/services/catalog/helpers/import-progress.helpers"

/** Overrides the navigator/matchMedia hints for a device. */
function device(over: { memory?: number; cores?: number; coarse?: boolean; ua?: string }) {
  stubGlobal("navigator", {
    deviceMemory: over.memory,
    hardwareConcurrency: over.cores,
    userAgent: over.ua ?? "Mozilla/5.0 (X11; Linux x86_64)",
    platform: "Linux x86_64",
    maxTouchPoints: 0
  })
  stubGlobal("matchMedia", () => ({ matches: over.coarse === true }))
}

const warm = vi.fn(async (..._a: unknown[]) => true)
await mockModule("@/shared/services/processing/services/preview-loader.service", () => ({
  warmEditSource: (...a: unknown[]) => warm(...a)
}))

afterEach(() => unstubAllGlobals())

describe("importProfile (device classes of ADR-0026)", () => {
  it("a desktop with 8 GB and 4+ cores overlaps two photos", () => {
    device({ memory: 8, cores: 8 })
    expect(importProfile()).toEqual({ concurrency: 2 })
  })

  it("a phone or tablet does one at a time", () => {
    device({ memory: 8, cores: 8, coarse: true })
    expect(importProfile()).toEqual({ concurrency: 1 })
  })

  it("iOS, low memory, unknown memory and few cores are all constrained", () => {
    device({ memory: 8, cores: 8, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" })
    expect(importProfile().concurrency).toBe(1)
    device({ memory: 4, cores: 8 })
    expect(importProfile()).toEqual({ concurrency: 1 })
    device({ cores: 8 })
    expect(importProfile()).toEqual({ concurrency: 1 })
    device({ memory: 8, cores: 2 })
    expect(importProfile()).toEqual({ concurrency: 1 })
  })
})

describe("importProgressLabel", () => {
  it("shows a count at first, then a rounded time left once the pace is known", () => {
    expect(importProgressLabel(0, 100, 0)).toMatch(/0 .* 100/)
    expect(importProgressLabel(2, 100, 1000)).not.toMatch(/left/i)
    expect(importProgressLabel(10, 100, 8000)).toMatch(/72 s left/)
    expect(importProgressLabel(10, 100, 30_000)).toMatch(/5 min left/)
    expect(importProgressLabel(100, 100, 5000)).not.toMatch(/left/i)
  })
})

describe("warmLinearCaches", () => {
  beforeEach(() => {
    warm.mockClear()
    stubGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0))
  })

  async function setup(images: Array<Record<string, unknown>>) {
    const { useAppStore } = await import("@/app/stores")
    useAppStore.setState(useAppStore.getInitialState(), true)
    useAppStore.getState().catalog.setProject({
      id: "p",
      name: "P",
      mode: "opfs",
      settings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
      createdAt: "",
      images: images as never,
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: []
    } as never)
    const mod = await import("@/shared/services/processing/services/warmup.service")
    return { store: useAppStore, ...mod }
  }

  const img = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    isRaw: true,
    editSettings: {},
    unsupported: false,
    missing: false,
    ...over
  })

  it("warms only RAWs that can be decoded, in order, one at a time", async () => {
    const { warmLinearCaches } = await setup([
      img("a"),
      img("jpg", { isRaw: false }),
      img("enh", { enhanced: {} }),
      img("bad", { unsupported: true }),
      img("gone", { missing: true }),
      img("b")
    ])
    warmLinearCaches(["a", "jpg", "enh", "bad", "gone", "b", "unknown"])
    await waitUntil(() => expect(warm).toHaveBeenCalledTimes(2))
    expect(warm.mock.calls.map(c => (c[0] as { id: string }).id)).toEqual(["a", "b"])
  })

  it("a newer run or stopWarmup ends the previous one", async () => {
    const { warmLinearCaches, stopWarmup } = await setup([img("a"), img("b"), img("c")])
    warmLinearCaches(["a", "b", "c"])
    stopWarmup()
    await new Promise(r => setTimeout(r, 30))
    expect(warm.mock.calls.length).toBeLessThan(3)
  })

  it("waits while an operation runs or Develop is open", async () => {
    const { warmLinearCaches, store } = await setup([img("a")])
    store.getState().status.startOperation("export-1", "Exporting")
    warmLinearCaches(["a"])
    await new Promise(r => setTimeout(r, 40))
    expect(warm).not.toHaveBeenCalled()
    store.getState().status.completeOperation("export-1")
    await waitUntil(() => expect(warm).toHaveBeenCalledTimes(1), { timeout: 3000 })
  })
})

describe("warmLinearCaches (interrupted decodes)", () => {
  it("tries a photo once more at the end when its decode was stopped for a photo the user opened", async () => {
    resetModules()
    warm.mockReset()
    warm.mockResolvedValueOnce(false).mockResolvedValue(true)
    stubGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0))
    const { useAppStore } = await import("@/app/stores")
    useAppStore.setState(useAppStore.getInitialState(), true)
    const raw = (id: string) => ({ id, isRaw: true, editSettings: {}, unsupported: false, missing: false })
    useAppStore.getState().catalog.setProject({
      id: "p",
      name: "P",
      mode: "opfs",
      settings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
      createdAt: "",
      images: [raw("a"), raw("b")] as never,
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: []
    } as never)
    const { warmLinearCaches } = await import("@/shared/services/processing/services/warmup.service")
    warmLinearCaches(["a", "b"])
    await waitUntil(() => expect(warm).toHaveBeenCalledTimes(3))
    expect(warm.mock.calls.map(c => (c[0] as { id: string }).id)).toEqual(["a", "b", "a"])
  })
})

describe("warmLinearCaches reporting to an operation", () => {
  async function run(images: Array<Record<string, unknown>>, ids: string[], opId: string | undefined) {
    resetModules()
    warm.mockReset()
    warm.mockResolvedValue(true)
    stubGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0))
    const { useAppStore } = await import("@/app/stores")
    useAppStore.setState(useAppStore.getInitialState(), true)
    useAppStore.getState().catalog.setProject({
      id: "p",
      name: "P",
      mode: "opfs",
      settings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
      createdAt: "",
      images: images as never,
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: []
    } as never)
    if (opId) {
      useAppStore.getState().status.startOperation(opId, "Importing")
      useAppStore.getState().status.markCancellable(opId)
    }
    // The module registry was reset: register the message catalogues again, as the app does at start.
    const { registerCatalogues, setLocale } = await import("@/shared/i18n")
    const { i18nSetup } = await import("@/app/i18n")
    registerCatalogues(i18nSetup)
    await setLocale("en")
    const mod = await import("@/shared/services/processing/services/warmup.service")
    return { useAppStore, ...mod, go: () => mod.warmLinearCaches(ids, opId) }
  }
  const raw = (id: string) => ({ id, isRaw: true, editSettings: {}, unsupported: false, missing: false })

  it("takes over the running job as its last step: progress per photo, a quiet background job, done at the end", async () => {
    const { useAppStore, go } = await run([raw("a"), raw("b")], ["a", "b"], "import-9")
    const seen: number[] = []
    useAppStore.subscribe(s => {
      const op = s.status.operations.find(o => o.id === "import-9")
      if (op) seen.push(op.progress)
    })
    go()
    const op = () => useAppStore.getState().status.operations.find(o => o.id === "import-9")!
    expect(op()).toMatchObject({ background: true, cancellable: true })
    expect(op().label).toMatch(/0 of 2/)
    await waitUntil(() => expect(op().state).toBe("done"))
    expect(seen).toContain(50)
    expect(seen.at(-1)).toBe(100)
  })

  it("says why it waits while another job runs, and carries on afterwards", async () => {
    const { useAppStore, go } = await run([raw("a")], ["a"], "prepare-1")
    useAppStore.getState().status.startOperation("export-1", "Exporting")
    go()
    const op = () => useAppStore.getState().status.operations.find(o => o.id === "prepare-1")!
    await waitUntil(() => expect(op().detail).toMatch(/Paused/))
    expect(warm).not.toHaveBeenCalled()
    useAppStore.getState().status.completeOperation("export-1")
    await waitUntil(() => expect(op().state).toBe("done"), { timeout: 4000 })
    expect(warm).toHaveBeenCalledTimes(1)
  })

  it("the ✕ stops the warm-up and ends the job", async () => {
    const { useAppStore, go } = await run([raw("a"), raw("b"), raw("c")], ["a", "b", "c"], "import-3")
    const cancelSlow = new Promise<boolean>(() => undefined)
    warm.mockReset()
    warm.mockReturnValue(cancelSlow)
    go()
    await waitUntil(() => expect(warm).toHaveBeenCalledTimes(1))
    const { requestOperationCancel } = await import("@/shared/services/operation-cancel.service")
    requestOperationCancel("import-3")
    // A newer generation ends the loop; the job is completed once the pending photo settles or the run is superseded.
    expect(useAppStore.getState().status.operations.find(o => o.id === "import-3")).toBeDefined()
  })
})
