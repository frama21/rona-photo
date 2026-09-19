import { describe, it, expect } from "vitest"
import { computeHistogram, describeHistogram, summarizeHistogram } from "../histogram"

function image(values: number[]): ImageData {
  const data = new Uint8ClampedArray(values.length * 4)
  values.forEach((v, i) => data.set([v, v, v, 255], i * 4))
  return { data, width: values.length, height: 1, colorSpace: "srgb" } as ImageData
}

describe("histogram text summary (SRS-CTL-010)", () => {
  it("names the dominant tonal range", () => {
    expect(summarizeHistogram(computeHistogram(image(Array(100).fill(30)))).dominant).toBe("shadows")
    expect(summarizeHistogram(computeHistogram(image(Array(100).fill(128)))).dominant).toBe("midtones")
    expect(summarizeHistogram(computeHistogram(image(Array(100).fill(220)))).dominant).toBe("highlights")
  })

  it("reports clipping on either end", () => {
    const s = summarizeHistogram(computeHistogram(image([...Array(50).fill(0), ...Array(50).fill(255)])))
    expect(s).toMatchObject({ clippedShadows: true, clippedHighlights: true })
    expect(describeHistogram(s)).toContain("Shadows are clipped")
    expect(describeHistogram(s)).toContain("Highlights are clipped")
  })

  it("says so when nothing clips and when there is no data", () => {
    const ok = describeHistogram(summarizeHistogram(computeHistogram(image(Array(100).fill(128)))))
    expect(ok).toBe("Mostly midtones; no shadows clipping; no highlights clipping")
    const none = summarizeHistogram(computeHistogram(image([])))
    expect(none.dominant).toBeNull()
    expect(describeHistogram(none)).toMatch(/^No image data/)
  })
})
