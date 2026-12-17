/**
 * Auto and AI buttons read the open photo, work for a while, then write. When another photo is opened meanwhile, the
 * result must not land on it. Every slow step is a gate the test opens by hand, so the order is fixed.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "../../../../test/store-test-utils"
import type { Mask } from "@/core/entities/masks"
import { createMask } from "@/core/entities/masks"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { useEditorStore } from "../../stores"
import { LightPanel } from "../../components/edit-panel/components/panels/LightPanel"
import { ColorPanel } from "../../components/edit-panel/components/panels/ColorPanel"
import { OpticsPanel } from "../../components/edit-panel/components/panels/OpticsPanel"
import { GeometryPanel } from "../../components/edit-panel/components/panels/GeometryPanel"
import { LutPanel } from "../../components/edit-panel/components/panels/LutPanel"
import { LutGallery } from "../../components/presets/components/LutGallery"
import { MaskingPanel } from "../../components/masking/panel/components/MaskingPanel"
import { animateAutoEnhance } from "../../components/ai-enhance"

/** The slow step of the button under test; `open` lets it finish. */
const gate = { wait: Promise.resolve() as Promise<void>, open: () => {} }

/** A small warm, unevenly lit photo, so every estimate finds something to correct. */
const pixels = () => {
  const data = new Uint8ClampedArray(64 * 64 * 4)
  for (let i = 0; i < data.length; i += 4) data.set([120 + (i % 64), 80, 40, 255], i)
  return { data, width: 64, height: 64, colorSpace: "srgb" } as ImageData
}
const aiMask = { current: null as unknown }

await mockModule("@/features/develop/components/edit-panel/helpers/sample-image-data.helpers", () => ({
  sampleActiveImageData: () => gate.wait.then(pixels)
}))
await mockModule("@/features/develop/components/edit-panel/helpers/geometry-panel.helpers", async original => ({
  ...original,
  sampleForUpright: () => gate.wait.then(pixels)
}))
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  importLutFile: () => gate.wait.then(() => "film.cube"),
  loadEditBitmap: async () => ({ width: 64, height: 64 })
}))
await mockModule("@/features/develop/components/masking/services/ai-mask.service", () => ({
  generateSubjectMask: () => gate.wait.then(() => ({ mask: aiMask.current, bitmap: null }))
}))
await mockModule("@/features/develop/components/presets/hooks", () => ({ usePresetPreviews: () => ({}) }))

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const photo = (id: string) => store.getState().catalog.images.find(i => i.id === id)!
const labels = (id: string) => photo(id).history.map(h => h.label)
/** Lets promise chains and dynamic imports settle. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 50)))

beforeEach(() => {
  store = resetStore(["a", "b"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  gate.wait = new Promise(resolve => (gate.open = resolve))
  aiMask.current = { ...createMask("radial", [] as Mask[], "ai-1"), name: "Mask 1: Subject (AI)" }
  stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion"), // Auto applies at once
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  }))
})
afterEach(() => {
  cleanup()
  getSnapshot().forEach(t => dismissToast(t.id))
  unstubAllGlobals()
})

/** Picks a LUT file in the panel's hidden input. */
const pickLut = (root: HTMLElement) =>
  fireEvent.change(root.querySelector("input[type=file]")!, { target: { files: [new File(["x"], "film.cube")] } })

const actions: Array<[name: string, label: string, start: () => Promise<void> | void]> = [
  [
    "Auto Enhance",
    "Auto Enhance",
    () => {
      render(<LightPanel />)
      fireEvent.click(screen.getByRole("button", { name: "Auto" }))
    }
  ],
  [
    "Auto WB",
    "Auto White Balance",
    () => {
      render(<ColorPanel compact />)
      fireEvent.click(screen.getByRole("button", { name: "Auto WB" }))
    }
  ],
  [
    "Remove CA",
    "Remove Chromatic Aberration",
    () => {
      render(<OpticsPanel />)
      fireEvent.click(screen.getByRole("button", { name: "Remove chromatic aberration" }))
    }
  ],
  [
    "Auto Upright",
    "Auto Upright",
    () => {
      render(<GeometryPanel compact />)
      fireEvent.click(screen.getByRole("button", { name: "Auto" }))
    }
  ],
  ["LUT import (desktop)", "LUT film.cube", () => void pickLut(render(<LutPanel />).container)],
  ["LUT import (mobile)", "LUT film.cube", () => void pickLut(render(<LutGallery />).container)],
  [
    "AI mask",
    "Added Mask 1: Subject (AI)",
    async () => {
      render(<MaskingPanel />)
      fireEvent.click(screen.getByRole("button", { name: "Create mask" }))
      fireEvent.click(await screen.findByRole("menuitem", { name: /Select subject/i }))
    }
  ]
]

describe("a slow Auto or AI action", () => {
  it.each(actions)("%s writes to its photo while that photo stays open", async (_name, label, start) => {
    await start()
    gate.open()
    await settle()
    expect(labels("a")).toEqual([label])
    expect(labels("b")).toEqual([])
  })

  it.each(actions)("%s changes nothing when another photo was opened meanwhile", async (_name, _label, start) => {
    await start()
    await settle()
    act(() => ed().openInEditor("b"))
    const before = photo("b")
    gate.open()
    await settle()
    expect(photo("b")).toBe(before)
    expect(labels("a")).toEqual([])
    expect(getSnapshot()).toEqual([])
  })
})

describe("animateAutoEnhance", () => {
  it("finishes on its own photo when another one opens during the animation", async () => {
    stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {}
    }))
    const frames: FrameRequestCallback[] = []
    stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f))
    const start = performance.now()
    const done = animateAutoEnhance({ exposure: 1 })
    frames.shift()!(start + 200)
    expect(photo("a").editSettings.exposure).toBeGreaterThan(0) // half way, not yet an undo step
    ed().openInEditor("b")
    const before = photo("b")
    while (frames.length > 0) frames.shift()!(start + 10_000)
    await done
    expect(photo("b")).toBe(before)
    expect(photo("a").editSettings.exposure).toBe(1)
    expect(labels("a")).toEqual(["Auto Enhance"])
  })
})
