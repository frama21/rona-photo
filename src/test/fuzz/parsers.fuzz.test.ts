/**
 * Fuzz/property coverage for parsers of untrusted input (SRS-NFR-013, TC-157): random and
 * pathological text must never hang or blow memory — each parser either rejects cleanly
 * (an Error) or returns something well-formed, always within a tight time bound.
 *
 * Complements the dedicated corpora that already exist: `src/core/entities/tests/integration-test/xmp-corpus.test.ts`
 * (camera-raw fixtures + a hostile fixture + a 200-case round-trip property test),
 * `render/__tests__/lut.test.ts` (cap tests), `decode/__tests__/tiff-chain.test.ts` (IFD cycles/
 * bombs), `masks/model/__tests__/hydrate.test.ts` (count/size caps). This file is the ReDoS/
 * timing sweep across all of them with generated, not hand-picked, garbage.
 */
import { describe, it, expect } from "bun:test"
import { parseXmpString, parseLrtemplate } from "@/core/entities/xmp"
import { parse3dlLUT, parseCubeLUT } from "@/core/render/helpers"
import { parsePresetFile } from "@/features/develop/components/presets"
import { needsExpansion } from "@/core/codecs/decode/helpers"
import { expandDng } from "@/core/codecs/decode/services/dng-expand.service"
import { buildDng } from "@/core/codecs/tests/unit-test/helpers/dng-builder"

/** Small seeded generator so a failure reproduces (same construction as the XMP round-trip test). */
function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deliberately awkward substrings: unterminated tags/quotes, repeated separators, nesting markers. */
const PIECES = [
  "<", ">", '"', "'", "=", "crs:", "xmp:", "rdf:", "Description", "Seq", "li",
  " ", "\n", "\t", "-", ".", "0", "9", "NaN", "Infinity", "{", "}", "[", "]",
  "true", "false", "LUT_3D_SIZE", "TITLE", "#", "settings", "ZSTR", "$$$/"
] // prettier-ignore

function garbage(rand: () => number, length: number): string {
  let out = ""
  while (out.length < length) out += PIECES[Math.floor(rand() * PIECES.length)]
  return out
}

/** Runs `fn` and asserts it returns or throws within `maxMs` — never hangs. */
function timeBounded(fn: () => void, maxMs: number): void {
  const start = performance.now()
  try {
    fn()
  } catch {
    // rejecting garbage is the correct, expected outcome
  }
  expect(performance.now() - start).toBeLessThan(maxMs)
}

describe("fuzz: pathological/random text stays within a tight time bound", () => {
  const rand = rng(2026092301)

  it("parseXmpString never hangs on generated garbage (200 cases)", () => {
    for (let i = 0; i < 200; i++) {
      const text = garbage(rand, 200 + Math.floor(rand() * 2000))
      timeBounded(() => parseXmpString(text), 200)
    }
  })

  it("parseLrtemplate never hangs on generated garbage (200 cases)", () => {
    for (let i = 0; i < 200; i++) {
      const text = garbage(rand, 200 + Math.floor(rand() * 2000))
      timeBounded(() => parseLrtemplate(text), 200)
    }
  })

  it("parseCubeLUT / parse3dlLUT never hang on generated garbage (200 cases each)", () => {
    for (let i = 0; i < 200; i++) {
      const text = garbage(rand, 200 + Math.floor(rand() * 2000))
      timeBounded(() => parseCubeLUT(text), 200)
      timeBounded(() => parse3dlLUT(text), 200)
    }
  })

  it("parsePresetFile never hangs on generated garbage, incl. near-valid JSON (200 cases)", () => {
    for (let i = 0; i < 200; i++) {
      // Half plain garbage, half garbage wrapped to look almost like a preset file.
      const text =
        rand() < 0.5 ? garbage(rand, 200 + Math.floor(rand() * 2000)) : `{"presets":[${garbage(rand, 100)}]}`
      timeBounded(() => parsePresetFile(text), 200)
    }
  })

  it("a deliberately catastrophic-looking XMP (many unterminated tags) still resolves fast", () => {
    const text = `<crs:${"a".repeat(5000)}="${"b".repeat(5000)}" `.repeat(50)
    timeBounded(() => parseXmpString(text), 500)
  })
})

describe("fuzz: damaged DNG files are rejected cleanly, within a time bound", () => {
  const rand = rng(2026122301)
  const seeds = [true, false].map(
    little =>
      new Uint8Array(
        buildDng({
          little,
          width: 8,
          height: 8,
          spp: 3,
          sub: true,
          tile: [4, 4],
          blocks: Array.from({ length: 4 }, () => new Uint8Array(96))
        })
      )
  )
  /** A valid file with a few bytes overwritten or its end cut off. */
  const mutant = (): ArrayBuffer => {
    const bytes = seeds[Math.floor(rand() * seeds.length)].slice()
    for (let n = 1 + Math.floor(rand() * 8); n > 0; n--)
      bytes[Math.floor(rand() * bytes.length)] = Math.floor(rand() * 256)
    return bytes.buffer.slice(0, rand() < 0.2 ? Math.floor(rand() * bytes.length) : bytes.length)
  }

  it("needsExpansion and expandDng survive mutated files (2000 cases)", async () => {
    const load = async () => async (_bytes: Uint8Array, width: number, height: number) => ({
      data: new Uint16Array(width * height * 3),
      width,
      height
    })
    for (let i = 0; i < 2000; i++) {
      const buffer = mutant()
      timeBounded(() => needsExpansion(buffer), 200)
      const start = performance.now()
      await expandDng(buffer, load).catch(e => expect(e).toBeInstanceOf(Error))
      expect(performance.now() - start).toBeLessThan(2000)
    }
  })
})
