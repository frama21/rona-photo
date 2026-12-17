/** The photo being dragged for an in-collection reorder is shared between the cell it leaves and the cell it lands on. */
import { afterEach, describe, expect, it } from "bun:test"
import { getDraggedPhoto, setDraggedPhoto } from "../../../services/photo-drag.service"

afterEach(() => setDraggedPhoto(null))

describe("photo drag", () => {
  it("has no dragged photo before a drag starts", () => {
    expect(getDraggedPhoto()).toBeNull()
  })

  it("remembers the photo a drag started on and forgets it when the drag ends", () => {
    setDraggedPhoto("photo-1")
    expect(getDraggedPhoto()).toBe("photo-1")
    setDraggedPhoto("photo-2")
    expect(getDraggedPhoto()).toBe("photo-2")
    setDraggedPhoto(null)
    expect(getDraggedPhoto()).toBeNull()
  })
})
