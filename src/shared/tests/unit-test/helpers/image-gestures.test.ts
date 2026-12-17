import { describe, expect, it } from "bun:test"
import { swipeDirection, wrapDegrees } from "@/shared/helpers"

describe("wrapDegrees", () => {
  it("wraps an angle difference into -180..180", () => {
    expect(wrapDegrees(10)).toBe(10)
    expect(wrapDegrees(-10)).toBe(-10)
    expect(wrapDegrees(190)).toBe(-170)
    expect(wrapDegrees(-190)).toBe(170)
    expect(wrapDegrees(180)).toBe(180)
    expect(wrapDegrees(-180)).toBe(-180)
  })
})

describe("swipeDirection", () => {
  it("is null when the pan moved too little", () => {
    expect(swipeDirection(30, 20)).toBeNull()
    expect(swipeDirection(50, 0)).toBeNull() // the threshold itself is not enough
  })

  it("picks the dominant horizontal direction", () => {
    expect(swipeDirection(80, 10)).toBe("right")
    expect(swipeDirection(-80, -10)).toBe("left")
  })

  it("picks vertical when it dominates, or when only the vertical travel is long enough", () => {
    expect(swipeDirection(10, 90)).toBe("down")
    expect(swipeDirection(-10, -90)).toBe("up")
    expect(swipeDirection(80, 120)).toBe("down")
    expect(swipeDirection(20, -60)).toBe("up")
  })
})
