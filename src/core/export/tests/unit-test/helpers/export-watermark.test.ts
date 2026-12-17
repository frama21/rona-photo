import { describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { drawWatermark } from "../../../helpers/export-watermark.helpers"
import type { ExportSettings } from "../../../../entities/preset/types/preset.types"

/** A context that records the text drawn and the state it was drawn with. */
function context() {
  const ctx = {
    font: "",
    fillStyle: "",
    shadowColor: "",
    shadowBlur: 0,
    globalAlpha: 0,
    at: [] as unknown[],
    measureText: vi.fn(() => ({ width: 100 })),
    fillText: vi.fn((text: string, x: number, y: number) => {
      ctx.at.push([text, x, y, ctx.font, ctx.fillStyle, ctx.shadowColor, ctx.shadowBlur])
    })
  }
  return ctx
}

const settings = (over: Record<string, unknown> = {}) =>
  ({
    watermark: { enabled: true, text: "© Me", position: "bottom-right", scale: 4, opacity: 80, ...over }
  }) as unknown as ExportSettings

const draw = async (s: ExportSettings) => {
  const ctx = context()
  await drawWatermark(ctx as unknown as OffscreenCanvasRenderingContext2D, 1000, 600, s, null)
  return ctx
}

describe("drawWatermark (text)", () => {
  it("sizes the font from the width, pads from the edges and applies the opacity to text and shadow", async () => {
    const ctx = await draw(settings())
    // 40 px font, 32 px pad: x = 1000 − 100 − 32, baseline = 600 − 40 − 32 + 40.
    expect(ctx.at).toEqual([
      [
        "© Me",
        868,
        568,
        "500 40px Inter, system-ui, sans-serif",
        "rgba(255, 255, 255, 0.8)",
        "rgba(0, 0, 0, 0.440)",
        6
      ]
    ])
    expect(ctx.shadowBlur).toBe(0)
  })

  it("never goes below a 12 px font", async () => {
    expect((await draw(settings({ scale: 0.1 }))).font).toContain("12px")
  })

  it.each([{ enabled: false }, { text: "   " }])("draws nothing with %j", async over => {
    expect((await draw(settings(over))).fillText).not.toHaveBeenCalled()
  })
})

describe("drawWatermark (image)", () => {
  const blob = new Blob(["logo"])
  const image = settings({ kind: "image", position: "top-center", scale: 10, opacity: 50 })

  /** Draws the logo and records the draw call with the alpha and shadow in force. */
  async function drawLogo(logo: Blob | null, decode: () => Promise<unknown>) {
    stubGlobal("createImageBitmap", decode)
    const ctx = context() as ReturnType<typeof context> & { drawImage: ReturnType<typeof vi.fn> }
    const calls: unknown[] = []
    ctx.drawImage = vi.fn((...a) => calls.push([...a.slice(1), ctx.globalAlpha, ctx.shadowBlur]))
    await drawWatermark(ctx as unknown as OffscreenCanvasRenderingContext2D, 1000, 600, image, logo)
    unstubAllGlobals()
    return { ctx, calls }
  }

  it("scales the logo to the width, keeps its aspect, places it and closes it", async () => {
    const close = vi.fn()
    const { ctx, calls } = await drawLogo(blob, async () => ({ width: 200, height: 100, close }))
    // 100 × 50 px box, 15 px pad, centred at the top.
    expect(calls).toEqual([[450, 15, 100, 50, 0.5, 2]])
    expect([ctx.globalAlpha, ctx.shadowBlur]).toEqual([1, 0])
    expect(close).toHaveBeenCalled()
  })

  it.each([
    ["there is no logo", null],
    ["the logo cannot be read", blob]
  ])("draws nothing, and does not fail the export, when %s", async (_name, logo) => {
    const { calls, ctx } = await drawLogo(logo, async () => Promise.reject(new Error("bad image")))
    expect(calls).toEqual([])
    expect(ctx.fillText).not.toHaveBeenCalled()
  })
})
