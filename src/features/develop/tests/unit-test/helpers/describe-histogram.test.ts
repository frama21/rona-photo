import { describe, it, expect } from "bun:test"
import { setLocale, t } from "@/shared/i18n"
import { describeHistogram } from "../../../components/histogram/helpers/describe-histogram.helpers"

const clipped = { clippedShadows: true, clippedHighlights: false, dominant: "midtones" as const }

describe("describeHistogram", () => {
  it("speaks English", () => {
    expect(describeHistogram(clipped, t)).toBe("Mostly midtones; Shadows are clipped; no highlight clipping")
    expect(describeHistogram({ clippedShadows: false, clippedHighlights: true, dominant: null }, t)).toBe(
      "No image data; no shadow clipping; Highlights are clipped"
    )
  })

  it("speaks Indonesian", async () => {
    await setLocale("id")
    try {
      expect(describeHistogram(clipped, t)).toBe(
        "Dominan midtone; Shadow terpotong; tidak ada highlight terpotong"
      )
    } finally {
      await setLocale("en")
    }
  })
})
