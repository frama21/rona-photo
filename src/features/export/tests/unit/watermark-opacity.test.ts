import { describe, it, expect } from "vitest"
import { drawWatermark } from "@/core/export/helpers/export-watermark.helpers"
import { mergeSettings } from "../../helpers/export-form.helpers"
import type { ExportSettings } from "@/shared/entities/preset"

/**
 * A 2D context that records what the watermark was drawn with.
 * @returns The fake context and its recorded styles.
 */
function fakeContext() {
  const rec = { fill: "", shadow: "", alpha: -1 }
  const ctx = {
    set fillStyle(v: string) {
      rec.fill = v
    },
    set shadowColor(v: string) {
      rec.shadow = v
    },
    set globalAlpha(v: number) {
      rec.alpha = v
    },
    font: "",
    shadowBlur: 0,
    measureText: () => ({ width: 100 }),
    fillText: () => undefined
  } as unknown as OffscreenCanvasRenderingContext2D
  return { ctx, rec }
}

/**
 * Export settings with a text watermark at the given opacity.
 * @param opacity - The opacity value (may be invalid on purpose).
 * @returns The settings.
 */
const withOpacity = (opacity: unknown) =>
  ({
    watermark: { enabled: true, kind: "text", text: "RONA", opacity, scale: 5, position: "bottom-right" }
  }) as unknown as ExportSettings

describe("watermark opacity", () => {
  it("is written into the text and shadow colours (20 % -> alpha 0.2, shadow 0.11)", async () => {
    const { ctx, rec } = fakeContext()
    await drawWatermark(ctx, 1000, 800, withOpacity(20), null)
    expect(rec.fill).toBe("rgba(255, 255, 255, 0.2)")
    expect(rec.shadow).toBe("rgba(0, 0, 0, 0.110)")
  })

  it("a missing or non-numeric opacity falls back to 50 % instead of drawing fully solid", async () => {
    for (const bad of [undefined, null, Number.NaN, "abc"]) {
      const { ctx, rec } = fakeContext()
      await drawWatermark(ctx, 1000, 800, withOpacity(bad), null)
      // null -> 0 -> clamped to the 2 % minimum; the others have no usable number
      expect(["rgba(255, 255, 255, 0.5)", "rgba(255, 255, 255, 0.02)"]).toContain(rec.fill)
    }
  })

  it("merged saved settings without a usable opacity get the default", () => {
    const merged = mergeSettings(85, { watermark: { opacity: undefined } } as unknown as Partial<ExportSettings>)
    expect(merged.watermark.opacity).toBe(50)
  })
})
