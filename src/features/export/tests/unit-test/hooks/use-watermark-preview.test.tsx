/** The watermark preview draws the thumbnail with the export's own watermark and redraws when the watermark changes. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, renderHook } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"
import type { ExportSettings } from "@/core/entities/preset"

type Wm = NonNullable<ExportSettings["watermark"]>
const bitmapFromUrl = vi.fn<(url: string) => Promise<ImageBitmap>>()
const watermarkLogo = vi.fn<(ref: string) => Promise<unknown>>()
const drawWatermark = vi.fn<(...args: unknown[]) => Promise<void>>()
const recordError = vi.fn<(message: string) => void>()
await mockModule("@/features/export/services", async original => ({ ...original, bitmapFromUrl, watermarkLogo }))
await mockModule("@/core/export", async original => ({ ...original, drawWatermark }))
await mockModule("@/shared/services", async original => ({ ...original, recordError }))

import { useWatermarkPreview } from "@/features/export/hooks"

const wm = (over: Partial<Wm> = {}): Wm => ({ enabled: false, kind: "text", text: "(c)", ...over }) as Wm
const settings = (watermark: Wm) => ({ format: "jpeg", quality: 80, watermark }) as unknown as ExportSettings
const bitmap = () => ({ width: 30, height: 20, close: vi.fn() })

const drawn: { source: unknown; at: number[] }[] = []
const layer = { getContext: () => ({ drawImage: vi.fn() }) }
let current: ReturnType<typeof bitmap>
let canvas: HTMLCanvasElement

beforeEach(() => {
  drawn.length = 0
  current = bitmap()
  bitmapFromUrl.mockReset().mockResolvedValue(current as unknown as ImageBitmap)
  watermarkLogo.mockReset().mockResolvedValue({ logo: true })
  drawWatermark.mockReset().mockResolvedValue(undefined)
  recordError.mockReset()
  stubGlobal(
    "OffscreenCanvas",
    class {
      constructor(
        public width: number,
        public height: number
      ) {}
      getContext = layer.getContext
    }
  )
  canvas = document.createElement("canvas")
  stubGetter(canvas, "getContext", () => () => ({
    drawImage: (source: unknown, ...at: number[]) => drawn.push({ source, at })
  }))
})
afterEach(unstubAllGlobals)

/** Renders the hook with its ref already pointing at the canvas. */
const render = (url: string | null, s: ExportSettings) =>
  renderHook(
    ({ u, st }) => {
      const ref = useWatermarkPreview(u, st)
      ref.current = canvas
      return ref
    },
    { initialProps: { u: url, st: s } }
  )

describe("useWatermarkPreview", () => {
  it("draws the thumbnail with the watermark switched on, sized like the photo", async () => {
    render("blob:t", settings(wm()))
    await waitUntil(() => expect(current.close).toHaveBeenCalled())
    const [, width, height, used, logo] = drawWatermark.mock.calls[0]!
    expect([width, height, logo]).toEqual([30, 20, null])
    expect((used as ExportSettings).watermark).toMatchObject({ enabled: true, text: "(c)" })
    expect(canvas.width).toBe(30)
    expect(canvas.height).toBe(20)
    expect(drawn).toHaveLength(1)
    expect(watermarkLogo).not.toHaveBeenCalled()
  })

  it("loads the logo of an image watermark", async () => {
    render("blob:t", settings(wm({ kind: "image", imageRef: "logo-1" })))
    await waitUntil(() => expect(drawWatermark).toHaveBeenCalled())
    expect(watermarkLogo).toHaveBeenCalledWith("logo-1")
    expect(drawWatermark.mock.calls[0]![4]).toEqual({ logo: true })
  })

  it("draws nothing while the thumbnail is still loading", async () => {
    render(null, settings(wm()))
    await act(async () => undefined)
    expect(bitmapFromUrl).not.toHaveBeenCalled()
  })

  it("redraws when a watermark field changes, and not for other settings", async () => {
    const hook = render("blob:t", settings(wm()))
    await waitUntil(() => expect(drawWatermark).toHaveBeenCalledTimes(1))
    hook.rerender({ u: "blob:t", st: { ...settings(wm()), quality: 50 } })
    await act(async () => undefined)
    expect(drawWatermark).toHaveBeenCalledTimes(1)
    hook.rerender({ u: "blob:t", st: settings(wm({ text: "other" })) })
    await waitUntil(() => expect(drawWatermark).toHaveBeenCalledTimes(2))
  })

  it("does not paint a drawing that finished after the preview moved on", async () => {
    let finish!: () => void
    drawWatermark.mockReturnValueOnce(new Promise<void>(resolve => (finish = resolve)))
    const hook = render("blob:t", settings(wm()))
    await waitUntil(() => expect(drawWatermark).toHaveBeenCalled())
    hook.unmount()
    finish()
    await waitUntil(() => expect(current.close).toHaveBeenCalled())
    expect(drawn).toHaveLength(0)
  })

  it("records the failure instead of throwing when the thumbnail cannot be decoded", async () => {
    bitmapFromUrl.mockRejectedValue(new Error("bad image"))
    render("blob:t", settings(wm()))
    await waitUntil(() => expect(recordError).toHaveBeenCalledWith("Watermark preview: bad image"))
  })
})
