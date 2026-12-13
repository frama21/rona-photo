import { describe, it, expect } from "vitest"
import type { RetouchSpot } from "@/shared/entities/edit-settings"
import { nudgeSpot, setSpotField, spotFields } from "../../../components/viewer/helpers/retouch-keys.helpers"

const spot: RetouchSpot = {
  id: "s",
  mode: "clone",
  dstX: 0.5,
  dstY: 0.4,
  srcX: 0.46,
  srcY: 0.4,
  radius: 0.02,
  feather: 50,
  opacity: 100
}
const disp = { width: 1000, height: 500 }

describe("clone/heal spots by numbers and keys (SRS-CTL-013, TC-068)", () => {
  it("shows the destination and the source as an offset from it", () => {
    const f = spotFields(spot)
    expect(f.x).toBeCloseTo(50)
    expect(f.y).toBeCloseTo(40)
    expect(f.offsetX).toBeCloseTo(-4)
    expect(f.offsetY).toBeCloseTo(0)
  })

  it("moves the destination alone, or the source by an offset, clamped into the image", () => {
    expect(setSpotField(spot, "x", 30)).toEqual({ dstX: 0.3 })
    expect(setSpotField(spot, "y", 300)).toEqual({ dstY: 1 })
    expect(setSpotField(spot, "offsetX", 10)).toEqual({ srcX: 0.6 })
    expect(setSpotField(spot, "offsetY", -80)).toEqual({ srcY: 0 })
    expect(setSpotField(spot, "x", NaN)).toEqual({})
  })

  it("nudges the focused ring by 1 px, 10 with Shift, and leaves red-eye sources alone", () => {
    expect(nudgeSpot(spot, "dst", "ArrowRight", false, disp)?.dstX).toBeCloseTo(0.501)
    expect(nudgeSpot(spot, "src", "ArrowDown", true, disp)?.srcY).toBeCloseTo(0.42)
    expect(nudgeSpot({ ...spot, mode: "redeye" }, "src", "ArrowLeft", false, disp)).toBeNull()
    expect(nudgeSpot(spot, "dst", "x", false, disp)).toBeNull()
    expect(nudgeSpot({ ...spot, dstX: 1 }, "dst", "ArrowRight", true, disp)?.dstX).toBe(1)
  })
})
