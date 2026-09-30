import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helper"
import { importProgressLabel } from "@/shared/services/catalog/helpers/import-progress.helper"

/** Overrides the navigator/matchMedia hints for a device. */
function device(over: { memory?: number; cores?: number; coarse?: boolean; ua?: string }) {
  vi.stubGlobal("navigator", {
    deviceMemory: over.memory,
    hardwareConcurrency: over.cores,
    userAgent: over.ua ?? "Mozilla/5.0 (X11; Linux x86_64)",
    platform: "Linux x86_64",
    maxTouchPoints: 0
  })
  vi.stubGlobal("matchMedia", () => ({ matches: over.coarse === true }))
}

const warm = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => true))
vi.mock("@/shared/services/processing/services/preview-loader.service", () => ({
  warmEditSource: (...a: unknown[]) => warm(...a)
}))

afterEach(() => vi.unstubAllGlobals())

describe("importProfile (device classes of ADR-0026)", () => {
  it("a desktop with 8 GB and 4+ cores overlaps two photos and warms up in the background", () => {
    device({ memory: 8, cores: 8 })
    expect(importProfile()).toEqual({ concurrency: 2, warmUp: true })
  })

  it("a phone or tablet does one at a time and never warms up", () => {
    device({ memory: 8, cores: 8, coarse: true })
    expect(importProfile()).toEqual({ concurrency: 1, warmUp: false })
  })

  it("iOS, low memory, unknown memory and few cores are all constrained", () => {
    device({ memory: 8, cores: 8, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" })
    expect(importProfile().concurrency).toBe(1)
    device({ memory: 4, cores: 8 })
    expect(importProfile()).toEqual({ concurrency: 1, warmUp: false })
    device({ cores: 8 })
    expect(importProfile()).toEqual({ concurrency: 1, warmUp: false })
    device({ memory: 8, cores: 2 })
    expect(importProfile()).toEqual({ concurrency: 1, warmUp: false })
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
    vi.stubGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0))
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
    await vi.waitFor(() => expect(warm).toHaveBeenCalledTimes(2))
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
    await vi.waitFor(() => expect(warm).toHaveBeenCalledTimes(1), { timeout: 3000 })
  })
})

describe("warmLinearCaches (interrupted decodes)", () => {
  it("tries a photo once more at the end when its decode was stopped for a photo the user opened", async () => {
    vi.resetModules()
    warm.mockReset()
    warm.mockResolvedValueOnce(false).mockResolvedValue(true)
    vi.stubGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0))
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
    await vi.waitFor(() => expect(warm).toHaveBeenCalledTimes(3))
    expect(warm.mock.calls.map(c => (c[0] as { id: string }).id)).toEqual(["a", "b", "a"])
  })
})
