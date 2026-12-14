import { describe, expect, it } from "vitest"
import type { EditSettings } from "@/shared/entities/edit-settings"
import { blendAutoEnhance } from "@/features/develop/components/ai-enhance"
import { toAutoSettings } from "@/features/develop/components/edit-panel/helpers/light-panel.helpers"

describe("Light Auto output", () => {
  it("keeps Light + Vibrance + Saturation only, snapped to each slider's step and range", () => {
    const out = toAutoSettings({
      exposure: 0.4567,
      shadows: -0.087,
      blacks: -11.98,
      highlights: -140,
      contrast: Number.NaN,
      vibrance: 12.4,
      saturation: -5.6,
      temp: 6200,
      tint: 4
    } as Partial<EditSettings>)
    expect(out).toEqual({
      exposure: 0.46,
      shadows: 0,
      blacks: -12,
      highlights: -100,
      vibrance: 12,
      saturation: -6
    })
    expect(Object.is((out as { shadows: number }).shadows, -0)).toBe(false)
  })

  it("moves each heuristic value toward the model only as far as the model is reliable", () => {
    const heuristic = { exposure: 1, whites: 0, highlights: -20, shadows: 10 } as Partial<EditSettings>
    const cnn = { exposure: 2, whites: -60, highlights: 60, shadows: -40, saturation: 50 } as Partial<EditSettings>
    const out = blendAutoEnhance(heuristic, cnn) as Record<string, number>
    expect(out.exposure).toBeCloseTo(1.58) // trusted: exposure R² 0.58
    expect(out.whites).toBeCloseTo(-9) // barely: whites R² 0.15
    expect(out.highlights).toBeCloseTo(-10.4) // a wild +60 only nudges it: highlights R² 0.12
    expect(blendAutoEnhance({ highlights: -5 }, { highlights: 90 }).highlights).toBe(0) // recovery only: never above 0
    expect(out.shadows).toBe(0) // recovery only: never pushed below 0
    expect(out.saturation).toBeCloseTo(6.5) // not in the heuristic: starts from neutral 0
    expect(blendAutoEnhance(heuristic, null)).toEqual(heuristic)
  })
})
