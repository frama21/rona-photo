import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { ActionHud } from "../../ActionHud"
import { resetActionHud, showAction } from "../../services"
import { describeMark } from "../../helpers"
import { emit } from "@/shared/events"
import { t } from "@/shared/i18n"

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  resetActionHud()
  vi.useRealTimers()
})

describe("describeMark", () => {
  it("words ratings, flags and labels, with the photo count when it is more than one", () => {
    expect(describeMark({ kind: "rating", ids: ["a"], value: 3 }, t)).toBe("Rated 3 stars")
    expect(describeMark({ kind: "rating", ids: ["a"], value: 0 }, t)).toBe("Rating cleared")
    expect(describeMark({ kind: "flag", ids: ["a"], value: "pick" }, t)).toBe("Picked")
    expect(describeMark({ kind: "label", ids: ["a", "b"], value: "red" }, t)).toBe("Red label, 2 photos")
  })

  it("words a removed colour label as cleared", () => {
    expect(describeMark({ kind: "label", ids: ["a"], value: "none" }, t)).toBe("Label cleared")
  })
})

describe("ActionHud", () => {
  it("shows what was just done, replaces itself, and goes away", () => {
    render(<ActionHud />)
    expect(screen.queryByText("Picked")).toBeNull()
    act(() => emit("photo-marked", { kind: "flag", ids: ["a"], value: "pick" }))
    expect(screen.getByText("Picked")).toBeInTheDocument()
    act(() => showAction("Rated 5 stars"))
    expect(screen.queryByText("Picked")).toBeNull()
    expect(screen.getByText("Rated 5 stars")).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(1300))
    expect(screen.queryByText("Rated 5 stars")).toBeNull()
  })

  it("ignores a mark that touched no photo", () => {
    render(<ActionHud />)
    act(() => emit("photo-marked", { kind: "rating", ids: [], value: 2 }))
    expect(screen.queryByText("Rated 2 stars")).toBeNull()
  })
})
