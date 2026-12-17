import { describe, expect, it } from "bun:test"
import type { EditSettings } from "@/core/entities/edit-settings"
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
})
