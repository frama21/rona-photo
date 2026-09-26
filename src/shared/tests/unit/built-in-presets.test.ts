import { describe, it, expect } from "vitest"
import { BUILT_IN_PRESETS } from "@/shared/entities/preset"

describe("built-in presets", () => {
  it("every look sets monochrome, so a color look picked after B&W clears it", () => {
    for (const p of BUILT_IN_PRESETS) expect(typeof p.settings.monochrome, p.name).toBe("boolean")
  })
})
