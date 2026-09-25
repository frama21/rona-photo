/**
 * A crafted .tif's IFD chain must never hang or overrun the buffer before UTIF ever sees it
 * (SRS-NFR-013/018): cycle detection, an IFD-count cap, and bounds checks on every read.
 */
import { describe, it, expect } from "vitest"
import { validateTiffChain } from "@/core/codecs/decode/services/decode-image.service"

/** A minimal classic little-endian TIFF header: "II", magic 42, first-IFD offset. */
function header(firstIfdOffset: number): number[] {
  return [0x49, 0x49, 42, 0, firstIfdOffset & 0xff, (firstIfdOffset >> 8) & 0xff, 0, 0]
}

/** A zero-entry IFD (2-byte count + 4-byte next-offset) — the smallest legal IFD for this parser. */
function ifd(nextOffset: number): number[] {
  return [0, 0, nextOffset & 0xff, (nextOffset >> 8) & 0xff, 0, 0]
}

function buffer(bytes: number[]): ArrayBuffer {
  return new Uint8Array(bytes).buffer
}

describe("validateTiffChain", () => {
  it("accepts a short, terminated, non-cyclic chain", () => {
    // header(8) -> IFD @8 (6 bytes) -> next @14 -> IFD @14 -> next 0 (end)
    const bytes = [...header(8), ...ifd(14), ...ifd(0)]
    expect(() => validateTiffChain(buffer(bytes))).not.toThrow()
  })

  it("rejects a self-referencing IFD chain instead of looping forever", () => {
    const bytes = [...header(8), ...ifd(8)] // the one IFD points back at itself
    const start = performance.now()
    expect(() => validateTiffChain(buffer(bytes))).toThrow(/Cyclic/)
    expect(performance.now() - start).toBeLessThan(200) // would hang forever in a naive walker
  })

  it("rejects a longer cycle (A -> B -> A)", () => {
    const bytes = [...header(8), ...ifd(14), ...ifd(8)]
    expect(() => validateTiffChain(buffer(bytes))).toThrow(/Cyclic/)
  })

  it("rejects a chain with more IFDs than the cap, bounded in time", () => {
    const ifdCount = 100
    const ifds: number[] = []
    for (let i = 0; i < ifdCount; i++) {
      const offset = 8 + i * 6
      const isLast = i === ifdCount - 1
      ifds.push(...ifd(isLast ? 0 : offset + 6))
    }
    const bytes = [...header(8), ...ifds]
    const start = performance.now()
    expect(() => validateTiffChain(buffer(bytes))).toThrow(/too many IFDs/)
    expect(performance.now() - start).toBeLessThan(200)
  })

  it("rejects an out-of-bounds IFD offset", () => {
    const bytes = [...header(9999)]
    expect(() => validateTiffChain(buffer(bytes))).toThrow(/out of bounds/)
  })

  it("rejects an out-of-bounds entry table (declared entryCount runs past the buffer)", () => {
    // entryCount = 1000 entries * 12 bytes would run far past this tiny buffer
    const bytes = [...header(8), 0xe8, 0x03, 0, 0, 0, 0]
    expect(() => validateTiffChain(buffer(bytes))).toThrow(/entries out of bounds/)
  })

  it("rejects a truncated header and a non-classic byte-order mark", () => {
    expect(() => validateTiffChain(buffer([0x49, 0x49, 42]))).toThrow(/Truncated/)
    expect(() => validateTiffChain(buffer([0x00, 0x00, 42, 0, 8, 0, 0, 0]))).toThrow(/byte-order/)
  })
})
