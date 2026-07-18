import { describe, it, expect } from "vitest"
import { parseCubeLUT } from "../lut"

function identityCube(size: number): string {
  const lines = [`TITLE "Identity"`, `LUT_3D_SIZE ${size}`]
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        lines.push(`${(r / (size - 1)).toFixed(6)} ${(g / (size - 1)).toFixed(6)} ${(b / (size - 1)).toFixed(6)}`)
      }
    }
  }
  return lines.join("\n")
}

describe("parseCubeLUT", () => {
  it("parses an identity LUT", () => {
    const lut = parseCubeLUT(identityCube(4))
    expect(lut.size).toBe(4)
    expect(lut.title).toBe("Identity")
    expect(lut.data.length).toBe(4 * 4 * 4 * 3)
    // First entry black, last entry white
    expect([...lut.data.slice(0, 3)]).toEqual([0, 0, 0])
    expect([...lut.data.slice(-3)]).toEqual([255, 255, 255])
  })

  it("handles comments and blank lines", () => {
    const text = "# comment\n\n" + identityCube(2)
    expect(parseCubeLUT(text).size).toBe(2)
  })

  it("rejects files without size", () => {
    expect(() => parseCubeLUT("0 0 0\n1 1 1")).toThrow(/LUT_3D_SIZE/)
  })

  it("rejects truncated data", () => {
    const lines = identityCube(3).split("\n").slice(0, 10).join("\n")
    expect(() => parseCubeLUT(lines)).toThrow(/expected/)
  })

  it("rejects 1D LUTs", () => {
    expect(() => parseCubeLUT("LUT_1D_SIZE 2\n0 0 0\n1 1 1")).toThrow(/1D/)
  })
})
