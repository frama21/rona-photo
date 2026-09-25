import { describe, it, expect, afterEach } from "vitest"
import { clearErrorLog, recentErrors, recordError } from "@/shared/services/error-log.service"

afterEach(() => clearErrorLog())

describe('error-log (ring buffer feeding "Copy diagnostics", SRS-FTR-040)', () => {
  it("keeps the most recent messages first", () => {
    recordError("first")
    recordError("second")
    expect(recentErrors()).toEqual(["second", "first"])
  })

  it("caps at 5 entries, dropping the oldest", () => {
    for (let i = 0; i < 8; i++) recordError(`e${i}`)
    expect(recentErrors()).toEqual(["e7", "e6", "e5", "e4", "e3"])
  })

  it("ignores an empty message", () => {
    recordError("")
    expect(recentErrors()).toEqual([])
  })
})
