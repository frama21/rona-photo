import { describe, it, expect } from "bun:test"
import { mergeSettings } from "../../../helpers"
import type { ExportSettings } from "@/core/entities/preset"

describe("watermark opacity", () => {
  it("merged saved settings without a usable opacity get the default", () => {
    const merged = mergeSettings(85, { watermark: { opacity: undefined } } as unknown as Partial<ExportSettings>)
    expect(merged.watermark.opacity).toBe(50)
  })
})
