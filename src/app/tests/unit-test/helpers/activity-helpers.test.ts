/** The small helpers of the activity panel: the label without its ellipsis and the color of a checklist step. */
import { describe, expect, it } from "bun:test"
import { stepColor, withoutEllipsis } from "../../../router/layouts/activity/helpers"

describe("withoutEllipsis", () => {
  it("cuts trailing dots and ellipsis characters only", () => {
    expect(withoutEllipsis("Detecting subject…")).toBe("Detecting subject")
    expect(withoutEllipsis("Importing...")).toBe("Importing")
    expect(withoutEllipsis("A.B")).toBe("A.B")
    expect(withoutEllipsis("…")).toBe("")
    expect(withoutEllipsis("x" + ".".repeat(5000) + "y")).toHaveLength(5002)
  })
})

describe("stepColor", () => {
  it("tells done, current and next steps apart", () => {
    expect(stepColor(0, 1)).toBe("text-status-success")
    expect(stepColor(1, 1)).toBe("text-foreground")
    expect(stepColor(2, 1)).toBe("text-muted-foreground")
  })
})
