/** Pure helpers of the Develop viewer: angle text, guide axis, retouch tools, gradient handles, transform pulse. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import type { LinearMask, RadialMask } from "@/core/entities/masks"
import { formatAngle } from "../../../components/viewer/helpers/crop-chrome.helpers"
import { axisOf } from "../../../components/viewer/helpers/guide-upright-overlay.helpers"
import { isRetouchTool } from "../../../components/viewer/helpers/image-viewer.helpers"
import {
  maskHandlePositions,
  maskHandleValueText
} from "../../../components/viewer/helpers/mask-key-handles.helpers"
import {
  dispatchTransformPulse,
  onTransformPulse
} from "../../../components/viewer/helpers/transform-pulse.helpers"
import type { ToolType } from "../../../types"

describe("formatAngle", () => {
  it("shows the straighten angle with its sign and one decimal", () => {
    expect(formatAngle(1.5, "en")).toBe("+1.5°")
    expect(formatAngle(-12, "en")).toBe("-12.0°")
  })
})

describe("axisOf", () => {
  it("calls a segment vertical when it is steeper than 45 degrees, horizontal otherwise", () => {
    expect(axisOf(1, 5)).toBe("vertical")
    expect(axisOf(-8, 2)).toBe("horizontal")
    expect(axisOf(-4, 4)).toBe("vertical") // the 45 degree tie goes to vertical
  })
})

describe("isRetouchTool", () => {
  it("is true for heal, clone and red eye only", () => {
    expect((["heal", "clone", "redeye"] as ToolType[]).map(isRetouchTool)).toEqual([true, true, true])
    expect((["none", "crop", "brush", "linear"] as ToolType[]).map(isRetouchTool)).toEqual([
      false,
      false,
      false,
      false
    ])
  })
})

describe("gradient handle helpers", () => {
  const toDisplay = (p: { x: number; y: number }) => ({ x: p.x * 200, y: p.y * 100 })
  const linear = { kind: "linear", x0: 0.1, y0: 0.2, x1: 0.9, y1: 0.8 } as LinearMask
  const radial = { kind: "radial", cx: 0.5, cy: 0.5, rx: 0.25, ry: 0.1, angle: 0 } as RadialMask

  it("places a linear mask's start and end where its gradient line ends", () => {
    expect(maskHandlePositions(linear, toDisplay, 200, 100)).toEqual([
      { handle: "start", at: { x: 20, y: 20 } },
      { handle: "end", at: { x: 180, y: 80 } }
    ])
  })

  it("places a radial mask's centre and radii, rotated with the ellipse", () => {
    const flat = maskHandlePositions(radial, toDisplay, 200, 100)
    expect(flat.map(h => h.handle)).toEqual(["center", "rx", "ry"])
    expect(flat[0].at).toEqual({ x: 100, y: 50 })
    expect(flat[1].at.x).toBeCloseTo(150)
    expect(flat[1].at.y).toBeCloseTo(50)
    expect(flat[2].at.x).toBeCloseTo(100)
    expect(flat[2].at.y).toBeCloseTo(60)
    const turned = maskHandlePositions({ ...radial, angle: 90 }, toDisplay, 200, 100)
    expect(turned[1].at.x).toBeCloseTo(100, 5)
    expect(Math.abs(turned[1].at.y - 50)).toBeCloseTo(50, 5)
  })

  it("announces the value of a nudged handle as percentages", () => {
    expect(maskHandleValueText("start", linear)).toBe("10.0%, 20.0%")
    expect(maskHandleValueText("end", linear)).toBe("90.0%, 80.0%")
    expect(maskHandleValueText("center", linear)).toBe("")
    expect(maskHandleValueText("rx", radial)).toBe("25.0%")
    expect(maskHandleValueText("ry", radial)).toBe("10.0%")
    expect(maskHandleValueText("center", radial)).toBe("50.0%, 50.0%")
  })
})

describe("transform pulse", () => {
  const unsubscribe: Array<() => void> = []
  afterEach(() => unsubscribe.splice(0).forEach(u => u()))

  it("hands each rotate or flip to the subscribers, and stops after unsubscribing", () => {
    const handler = vi.fn()
    const off = onTransformPulse(handler)
    unsubscribe.push(off)
    dispatchTransformPulse("rotateLeft")
    dispatchTransformPulse("flipH")
    expect(handler.mock.calls.map(c => c[0])).toEqual(["rotateLeft", "flipH"])
    off()
    dispatchTransformPulse("flipV")
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it("ignores a pulse event that carries no transform", () => {
    const handler = vi.fn()
    unsubscribe.push(onTransformPulse(handler))
    window.dispatchEvent(new CustomEvent("rona:transform-pulse"))
    expect(handler).not.toHaveBeenCalled()
  })
})
