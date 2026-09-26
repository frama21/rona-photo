import { describe, it, expect } from "vitest"
import { solveGuidedUpright } from "../../crop/helpers/guided-upright.helper"
import type { GuideLine } from "@/modules/develop/crop/types/guided-upright.types"

/**
 * `transformUV` is an INVERSE map: it samples the source at
 * p_source.x = p_out.x / (1 + kv·1.2·p_out.y), so a source point at
 * (src_x, src_y) appears in the OUTPUT at src_x · (1 + kv·1.2·src_y) (with the
 * y-keystone off). Straightening ⇒ the two guides' top/bottom separation
 * equalizes in the OUTPUT. Coords are centered, y-up.
 */
function sourceToOutputX(srcX: number, srcYup: number, kv: number): number {
  return srcX * (1 + kv * 1.2 * srcYup)
}

describe("solveGuidedUpright", () => {
  it("returns zero correction for already-parallel verticals", () => {
    const lines: GuideLine[] = [
      { x1: 0.3, y1: 0, x2: 0.3, y2: 1, axis: "vertical" },
      { x1: 0.7, y1: 0, x2: 0.7, y2: 1, axis: "vertical" }
    ]
    const r = solveGuidedUpright(lines)
    expect(r.vertical).toBe(0)
    expect(r.horizontal).toBe(0)
  })

  it("produces a keystone that straightens converging verticals (correct sign)", () => {
    // Verticals converging toward the TOP (narrower at top) — a look-up shot.
    // Top edge (y=0 screen) is narrow, bottom (y=1) is wide.
    const lines: GuideLine[] = [
      { x1: 0.45, y1: 0, x2: 0.2, y2: 1, axis: "vertical" },
      { x1: 0.55, y1: 0, x2: 0.8, y2: 1, axis: "vertical" }
    ]
    const r = solveGuidedUpright(lines)
    expect(r.vertical).not.toBe(0)

    const kv = r.vertical / 100
    // Source separations: 0.1 at top, 0.6 at bottom (strongly converging up).
    const srcTopSep = Math.abs(0.55 - 0.45)
    const srcBotSep = Math.abs(0.8 - 0.2)
    // Output separations after the inverse map straightens the guides.
    const outTopSep = Math.abs(sourceToOutputX(0.55 - 0.5, 0.5 - 0, kv) - sourceToOutputX(0.45 - 0.5, 0.5 - 0, kv))
    const outBotSep = Math.abs(sourceToOutputX(0.8 - 0.5, 0.5 - 1, kv) - sourceToOutputX(0.2 - 0.5, 0.5 - 1, kv))
    // Convergence (top/bottom mismatch) must shrink dramatically toward parallel.
    expect(Math.abs(outTopSep - outBotSep)).toBeLessThan(Math.abs(srcTopSep - srcBotSep) * 0.2)
  })

  it("drives horizontal keystone from horizontal guides only", () => {
    const lines: GuideLine[] = [
      { x1: 0, y1: 0.4, x2: 1, y2: 0.3, axis: "horizontal" },
      { x1: 0, y1: 0.6, x2: 1, y2: 0.7, axis: "horizontal" }
    ]
    const r = solveGuidedUpright(lines)
    expect(r.horizontal).not.toBe(0)
    expect(r.vertical).toBe(0)
  })

  it("needs at least two lines per axis", () => {
    expect(solveGuidedUpright([{ x1: 0.3, y1: 0, x2: 0.2, y2: 1, axis: "vertical" }])).toEqual({
      vertical: 0,
      horizontal: 0,
      clamped: false
    })
  })

  it("flags clamped when the vanishing point sits inside the frame", () => {
    // Steeply converging lines meeting near the middle → unreliable.
    const lines: GuideLine[] = [
      { x1: 0.1, y1: 0, x2: 0.5, y2: 0.5, axis: "vertical" },
      { x1: 0.9, y1: 0, x2: 0.5, y2: 0.5, axis: "vertical" }
    ]
    const r = solveGuidedUpright(lines)
    expect(r.clamped).toBe(true)
  })
})
