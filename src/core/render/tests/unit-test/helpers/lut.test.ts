import { describe, it, expect } from "bun:test"
import { parse3dlLUT, parseCubeLUT, parseLUT } from "../../../helpers/lut.helpers"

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
    expect(lut.data).toHaveLength(4 * 4 * 4 * 3)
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

  it("rejects a LUT_3D_SIZE past the cap (SRS-NFR-018), before allocating any data", () => {
    expect(() => parseCubeLUT("LUT_3D_SIZE 66")).toThrow(/exceeds/)
  })
})

/** .3dl: mesh line then integer triples with blue fastest, 10-bit scale. */
function identity3dl(size: number): string {
  const max = 1023
  const lines = [`# comment`, Array.from({ length: size }, (_, i) => Math.round((i * max) / (size - 1))).join(" ")]
  for (let r = 0; r < size; r++)
    for (let g = 0; g < size; g++)
      for (let b = 0; b < size; b++) lines.push([r, g, b].map(v => Math.round((v * max) / (size - 1))).join(" "))
  return lines.join("\n")
}

describe("parse3dlLUT", () => {
  it("parses an identity 3dl into the r-fastest layout the shader samples", () => {
    // Size 4: the mesh line is recognised by having MORE than 3 values, so a 3-point .3dl would be
    // misread as data (v1.3.0 quirk; real LUTs are 17/33/65 points).
    const lut = parse3dlLUT(identity3dl(4))
    expect(lut.size).toBe(4)
    const at = (r: number, g: number, b: number) =>
      Array.from(lut.data.subarray((b * 16 + g * 4 + r) * 3, (b * 16 + g * 4 + r) * 3 + 3))
    expect(at(0, 0, 0)).toEqual([0, 0, 0])
    expect(at(3, 0, 0)).toEqual([255, 0, 0])
    expect(at(0, 3, 0)).toEqual([0, 255, 0])
    expect(at(0, 0, 3)).toEqual([0, 0, 255])
    expect(at(3, 3, 3)).toEqual([255, 255, 255])
  })

  it("rejects an incomplete table", () => {
    expect(() => parse3dlLUT("0 1 2\n0 0 0\n1 1 1")).toThrow(/Invalid .3dl/)
  })

  it("rejects a mesh size past the cap (SRS-NFR-018)", () => {
    const meshLine = Array.from({ length: 66 }, (_, i) => i).join(" ")
    expect(() => parse3dlLUT(`${meshLine}\n0 0 0\n1 1 1\n1 1 1`)).toThrow(/exceeds/)
  })
})

describe("parseLUT dispatch", () => {
  it("picks the parser from the file extension, case-insensitively", () => {
    expect(parseLUT("Look.3DL", identity3dl(2)).size).toBe(2)
    expect(parseLUT("look.cube", identityCube(2)).size).toBe(2)
  })
})

describe("parse3dlLUT bit depth", () => {
  it.each([
    [4095, "12-bit"],
    [65535, "16-bit"]
  ])("scales by %i for %s values", max => {
    const rows = Array.from({ length: 8 }, (_, i) => (i === 7 ? `${max} ${max} ${max}` : "0 0 0"))
    const lut = parse3dlLUT(rows.join("\n"))
    expect([...lut.data.slice(-3)]).toEqual([255, 255, 255])
    expect([...lut.data.slice(0, 3)]).toEqual([0, 0, 0])
  })
})

describe("parseCubeLUT domain", () => {
  it("normalises values from the declared domain to bytes", () => {
    const rows = [
      "LUT_3D_SIZE 2",
      "DOMAIN_MIN -1 -1 -1",
      "DOMAIN_MAX 3 3 3",
      ...Array.from({ length: 8 }, () => "-1 1 3")
    ]
    expect([...parseCubeLUT(rows.join("\n")).data.slice(0, 3)]).toEqual([0, 128, 255])
  })
})
