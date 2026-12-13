import { describe, it, expect } from "vitest"
import { parseRawColor } from "../../color/helpers/raw-color.helpers"
import { decodeLinearCache } from "../../color/helpers/linear-image.helpers"
import { cameraProfileFor, finishPv2 } from "../../color/profiles/helpers/camera-profile.helpers"
import { IDENTITY_MAT3 } from "../../color/constants/raw-color.constants"

/** Deterministic PRNG so failures reproduce. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

/** A random JSON-ish junk value (numbers of every kind, strings, arrays, objects, null). */
function junk(r: () => number, depth = 0): unknown {
  const k = Math.floor(r() * 9)
  const nums = [NaN, Infinity, -Infinity, 0, -0, 1e308, -1e-308, 65535, -1, 0.5]
  if (depth > 3 || k === 0) return nums[Math.floor(r() * nums.length)]
  if (k === 1) return "x".repeat(Math.floor(r() * 5))
  if (k === 2) return null
  if (k === 3) return undefined
  if (k === 4) return Array.from({ length: Math.floor(r() * 6) }, () => junk(r, depth + 1))
  if (k === 5)
    return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => nums[Math.floor(r() * nums.length)]))
  if (k === 6) return { cam_mul: junk(r, depth + 1), rgb_cam: junk(r, depth + 1), cam_xyz: junk(r, depth + 1) }
  return r() * 4 - 2
}

describe("PV2 readers under hostile input (fuzz)", () => {
  it("parseRawColor never throws and always returns a finite, sane colour", () => {
    const r = rng(7)
    for (let i = 0; i < 3000; i++) {
      const input = { cam_mul: junk(r), rgb_cam: junk(r), cam_xyz: junk(r), dng_levels: junk(r) }
      const c = parseRawColor(input as never)
      expect(c.camToSrgb).toHaveLength(9)
      c.camToSrgb.forEach(v => expect(Number.isFinite(v)).toBe(true))
      expect(c.asShotKelvin).toBeGreaterThanOrEqual(2000)
      expect(c.asShotKelvin).toBeLessThanOrEqual(50000)
      expect(Math.abs(c.asShotTint)).toBeLessThanOrEqual(150)
      expect(Number.isFinite(c.baselineExposure)).toBe(true)
    }
  })

  it("broken colour data falls back to identity/daylight and still renders neutral grey as grey", () => {
    const c = parseRawColor({ rgb_cam: [[NaN, 1, 2]], cam_mul: [0, 0, 0] })
    expect(c.camToSrgb).toEqual(IDENTITY_MAT3)
    const [r, g, b] = finishPv2([0.18, 0.18, 0.18], cameraProfileFor("rona-neutral"), 1)
    expect(Math.abs(r - g)).toBeLessThan(1e-6)
    expect(Math.abs(g - b)).toBeLessThan(1e-6)
  })

  it("decodeLinearCache never throws on random bytes", async () => {
    const r = rng(11)
    for (let i = 0; i < 500; i++) {
      const bytes = new Uint8Array(Math.floor(r() * 200))
      for (let j = 0; j < bytes.length; j++) bytes[j] = Math.floor(r() * 256)
      const tag = r() < 0.5 ? "RONA-LIN1" : "RONALIN2"
      if (r() < 0.7) bytes.set(new TextEncoder().encode(tag).subarray(0, Math.min(tag.length, bytes.length)))
      await expect(decodeLinearCache(bytes.buffer)).resolves.toBeDefined()
    }
  })

  it("finishPv2 stays finite and non-negative for any profile, amount and colour", () => {
    const r = rng(3)
    const ids = ["rona-color", "rona-neutral", "linear", "bogus"]
    for (let i = 0; i < 3000; i++) {
      const work: [number, number, number] = [r() * 40 - 5, r() * 40 - 5, r() * 40 - 5]
      finishPv2(work, cameraProfileFor(ids[i % 4]), r() * 2).forEach(v => {
        expect(Number.isFinite(v)).toBe(true)
        expect(v).toBeGreaterThanOrEqual(0)
      })
    }
  })
})
