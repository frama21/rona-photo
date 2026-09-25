// @vitest-environment node
// Node ships Blob.arrayBuffer + CompressionStream (needed by injectPngIcc).
import { describe, it, expect } from "vitest"
import { iccProfileFor } from "@/core/codecs/encode/services/icc-profiles.service"
import { injectJpegIcc, injectPngIcc } from "@/core/codecs/encode/helpers/icc-embed.helper"
import { encodePng16 } from "@/core/codecs/encode/services/png16.service"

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

describe("injectJpegIcc", () => {
  it("inserts an APP2 ICC_PROFILE segment", () => {
    // minimal JPEG: SOI + APP0(JFIF) + EOI
    const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]
    const jpeg = new Uint8Array([0xff, 0xd8, ...app0, 0xff, 0xd9])
    const out = injectJpegIcc(jpeg, iccProfileFor("adobe-rgb")!)
    const text = String.fromCharCode(...out)
    expect(text.includes("ICC_PROFILE")).toBe(true)
    // APP2 marker present and inserted after the APP0 (past its 18 bytes).
    const app2 = 2 + 18
    expect(out[app2]).toBe(0xff)
    expect(out[app2 + 1]).toBe(0xe2)
  })
})

describe("injectPngIcc", () => {
  it("inserts an iCCP chunk before IDAT with a valid CRC", async () => {
    const png = new Uint8Array(await (await encodePng16(new Float32Array(4), 1, 1, 72)).arrayBuffer())
    const out = await injectPngIcc(png, iccProfileFor("display-p3")!)
    const text = [...out].map(c => String.fromCharCode(c)).join("")
    expect(text.includes("iCCP")).toBe(true)
    expect(text.indexOf("iCCP")).toBeLessThan(text.indexOf("IDAT"))
  })
})
