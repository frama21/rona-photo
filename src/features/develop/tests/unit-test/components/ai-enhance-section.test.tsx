/** Mobile Detail > AI: pick Denoise or Super-Resolution, set its option and where the result goes, then run it. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ImageRecord } from "@/core/entities/image-record"
import type { EnhanceMode, EnhanceOption } from "@/shared/services/enhance/types"

let models = { denoise: true, superres: true }
const executeEnhancement = vi.fn(async (_t: ImageRecord[], _o: EnhanceOption, _m: EnhanceMode) => {})
await mockModule("@/shared/services/enhance/helpers", () => ({
  probeModel: async (kind: string) => (kind === "denoise" ? models.denoise : models.superres),
  executeEnhancement
}))

import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import { useEditorStore } from "../../../stores"
import { AiEnhanceSection } from "../../../components/ai-enhance/components/AiEnhanceSection"

/** Loads the photo being edited into the stores. */
function edit(over: Partial<ImageRecord> = {}) {
  resetStore([])
  useAppStore.setState(s => ({ catalog: { ...s.catalog, images: [makeImageRecord("a", over)] } }))
  useEditorStore.setState({ editingImageId: "a" })
}

const mount = async () => {
  const view = render(<AiEnhanceSection />)
  await act(async () => {}) // the model probes resolve
  return view
}
const card = (name: RegExp) => screen.getByRole("button", { name })
/** The run button is the last button of the section. */
const run = () => screen.getAllByRole("button").at(-1) as HTMLButtonElement

beforeEach(() => {
  models = { denoise: true, superres: true }
  executeEnhancement.mockClear()
  edit({ isRaw: true })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useEditorStore.setState({ editingImageId: null })
})

describe("AiEnhanceSection", () => {
  it("renders nothing when no photo is being edited", async () => {
    useEditorStore.setState({ editingImageId: null })
    const { container } = await mount()
    expect(container.textContent).toBe("")
  })

  it("explains that it works on RAW photos instead of offering controls for another photo", async () => {
    edit({ isRaw: false })
    await mount()
    expect(screen.getByText("Works on RAW photos")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("starts with nothing chosen and the run button disabled", async () => {
    await mount()
    expect(card(/AI Denoise/).getAttribute("aria-pressed")).toBe("false")
    expect(card(/AI Super-Resolution/).getAttribute("aria-pressed")).toBe("false")
    expect(run().textContent).toBe("Choose an enhancement above")
    expect(run().disabled).toBe(true)
    fireEvent.click(run())
    expect(executeEnhancement).not.toHaveBeenCalled()
  })

  it("Denoise shows a strength slider and runs with that strength as a new copy", async () => {
    await mount()
    fireEvent.click(card(/AI Denoise/))
    expect(card(/AI Denoise/).getAttribute("aria-pressed")).toBe("true")
    expect(run().textContent).toBe("Denoise")
    expect(screen.getByText("50%")).toBeTruthy()
    // The slider applies a key step on the next frame: run frames at once.
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(cb => (cb(0), 1))
    const strength = screen.getByRole("slider", { name: "Denoise strength" })
    fireEvent.keyDown(strength, { key: "ArrowRight" })
    fireEvent.keyUp(strength, { key: "ArrowRight" })
    expect(screen.getByText("51%")).toBeTruthy()
    fireEvent.click(run())
    expect(executeEnhancement).toHaveBeenCalledTimes(1)
    const [targets, option, mode] = executeEnhancement.mock.calls[0] ?? []
    expect(targets?.map(i => i.id)).toEqual(["a"])
    expect(option).toEqual({ type: "denoise", strength: 51 })
    expect(mode).toBe("duplicate")
  })

  it("Super-Resolution offers 2x and 4x and runs with the chosen scale", async () => {
    await mount()
    fireEvent.click(card(/AI Super-Resolution/))
    expect(run().textContent).toBe("Enlarge 2×")
    expect(card(/^2×$/).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(card(/^4×$/))
    expect(card(/^4×$/).getAttribute("aria-pressed")).toBe("true")
    expect(card(/^2×$/).getAttribute("aria-pressed")).toBe("false")
    expect(run().textContent).toBe("Enlarge 4×")
    fireEvent.click(run())
    expect(executeEnhancement.mock.calls[0]?.[1]).toEqual({ type: "superres", scale: 4 })
  })

  it("Save as switches between a new copy and replacing the original, and says what will happen", async () => {
    await mount()
    fireEvent.click(card(/AI Denoise/))
    expect(screen.getByText("Keeps the original and adds an enhanced copy.")).toBeTruthy()
    fireEvent.click(card(/Replace original/))
    expect(card(/Replace original/).getAttribute("aria-pressed")).toBe("true")
    expect(card(/New copy/).getAttribute("aria-pressed")).toBe("false")
    expect(screen.getByText("Overwrites this photo with the enhanced version.")).toBeTruthy()
    fireEvent.click(run())
    expect(executeEnhancement.mock.calls[0]?.[2]).toBe("replace")
  })

  it("switching the choice swaps the option controls", async () => {
    await mount()
    fireEvent.click(card(/AI Denoise/))
    expect(screen.queryByRole("slider")).not.toBeNull()
    fireEvent.click(card(/AI Super-Resolution/))
    expect(screen.queryByRole("slider")).toBeNull()
    expect(screen.queryByRole("button", { name: /^4×$/ })).not.toBeNull()
  })

  it("disables a card whose model is not installed and says so", async () => {
    models = { denoise: false, superres: true }
    await mount()
    const denoise = card(/AI Denoise/) as HTMLButtonElement
    expect(denoise.disabled).toBe(true)
    expect(denoise.textContent).toContain("Model not installed")
    expect((card(/AI Super-Resolution/) as HTMLButtonElement).disabled).toBe(false)
    models = { denoise: true, superres: false }
    cleanup()
    await mount()
    expect((card(/AI Super-Resolution/) as HTMLButtonElement).textContent).toContain("Model not installed")
  })

  it("while an enhancement runs, the cards lock and the button reports it", async () => {
    await mount()
    fireEvent.click(card(/AI Denoise/))
    act(() => useAppStore.getState().status.startOperation("enhance-batch-1", "Enhancing"))
    expect((card(/AI Denoise/) as HTMLButtonElement).disabled).toBe(true)
    expect((card(/AI Super-Resolution/) as HTMLButtonElement).disabled).toBe(true)
    expect(run().textContent).toContain("Enhancing…")
  })

  it("does not apply the model probes after unmount", async () => {
    const { unmount } = render(<AiEnhanceSection />)
    unmount()
    await act(async () => {})
    expect(document.body.textContent).toBe("")
  })
})
