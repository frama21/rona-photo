// @vitest-environment node
import { describe, it, expect } from "vitest"
import { iccProfileFor } from "@/core/codecs/encode/services/icc-profiles.service"

function ascii(bytes: Uint8Array, off: number, len: number): string {
  return String.fromCharCode(...bytes.slice(off, off + len))
}
function u32(bytes: Uint8Array, off: number): number {
  return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0
}
function s15f16(bytes: Uint8Array, off: number): number {
  // signed 32-bit / 65536
  const raw = u32(bytes, off)
  return (raw > 0x7fffffff ? raw - 0x100000000 : raw) / 65536
}

describe("iccProfileFor", () => {
  it("returns null for sRGB", () => {
    expect(iccProfileFor("srgb")).toBeNull()
    expect(iccProfileFor("unknown")).toBeNull()
  })

  it("builds a structurally valid ICC v2 display profile", () => {
    const p = iccProfileFor("display-p3")!
    expect(u32(p, 0)).toBe(p.length) // profile size field
    expect(ascii(p, 12, 4)).toBe("mntr") // device class
    expect(ascii(p, 16, 4)).toBe("RGB ") // data color space
    expect(ascii(p, 20, 4)).toBe("XYZ ") // PCS
    expect(ascii(p, 36, 4)).toBe("acsp") // signature
    // PCS illuminant is D50.
    expect(s15f16(p, 68)).toBeCloseTo(0.9642, 3)
    expect(s15f16(p, 72)).toBeCloseTo(1.0, 3)
    expect(s15f16(p, 76)).toBeCloseTo(0.8249, 3)
  })

  it("carries the correct D50-adapted primaries in rXYZ (columns sum to D50 white)", () => {
    const p = iccProfileFor("display-p3")!
    const count = u32(p, 128)
    const find = (sig: string): { offset: number; size: number } => {
      for (let i = 0; i < count; i++) {
        const e = 132 + i * 12
        if (ascii(p, e, 4) === sig) return { offset: u32(p, e + 4), size: u32(p, e + 8) }
      }
      throw new Error(`tag ${sig} not found`)
    }
    const readXYZ = (sig: string): [number, number, number] => {
      const { offset } = find(sig)
      expect(ascii(p, offset, 4)).toBe("XYZ ")
      return [s15f16(p, offset + 8), s15f16(p, offset + 12), s15f16(p, offset + 16)]
    }
    const r = readXYZ("rXYZ")
    const g = readXYZ("gXYZ")
    const b = readXYZ("bXYZ")
    expect(r[0]).toBeCloseTo(0.51512, 3) // Display P3 red X (D50)
    // Columns sum to the D50 white point.
    expect(r[0] + g[0] + b[0]).toBeCloseTo(0.9642, 2)
    expect(r[1] + g[1] + b[1]).toBeCloseTo(1.0, 2)
    expect(r[2] + g[2] + b[2]).toBeCloseTo(0.8249, 2)
    // rTRC/gTRC/bTRC all present.
    for (const t of ["rTRC", "gTRC", "bTRC"]) expect(() => find(t)).not.toThrow()
  })
})
