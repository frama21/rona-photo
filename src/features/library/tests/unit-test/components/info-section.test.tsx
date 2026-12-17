/** The metadata panel's editable Info block: title, caption, copyright and location, saved when a field loses focus. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { InfoSection } from "../../../components/MetadataPanel/InfoSection"

const image = (id = "a") => useAppStore.getState().catalog.images.find(i => i.id === id)!
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const hint = () => document.getElementById("meta-location-hint")?.textContent
/** Types into a field and leaves it. */
const edit = (label: string, value: string) => {
  fireEvent.change(field(label), { target: { value } })
  fireEvent.blur(field(label))
}
const setMeta = (meta: object, exif?: object) =>
  act(() =>
    useAppStore.setState(s => {
      const img = s.catalog.images[0]
      Object.assign(img.metadata, meta)
      if (exif) Object.assign(img.exif, exif)
    })
  )

beforeEach(() => resetStore(["a", "b"]))
afterEach(cleanup)

describe("InfoSection — text fields", () => {
  it("shows the saved text and saves a changed field on blur", () => {
    setMeta({ title: "Dunes" })
    render(<InfoSection image={image()} />)
    expect(field("Title").value).toBe("Dunes")
    edit("Caption", "Evening light")
    edit("Copyright", "© Me")
    expect(image().metadata).toMatchObject({ title: "Dunes", caption: "Evening light", copyright: "© Me" })
    expect(image("b").metadata).toEqual({})
  })

  it("does not write when the text is unchanged", () => {
    render(<InfoSection image={image()} />)
    const before = image().metadata
    edit("Title", "") // still empty
    expect(image().metadata).toBe(before)
  })

  it("lets a field be emptied again", () => {
    setMeta({ title: "Dunes" })
    render(<InfoSection image={image()} />)
    edit("Title", "")
    expect(image().metadata.title).toBe("")
  })

  it("does nothing when the photo is no longer in the catalog", () => {
    const stale = image()
    render(<InfoSection image={stale} />)
    act(() => useAppStore.getState().catalog.removeImages(["a"]))
    edit("Title", "Ghost")
    expect(useAppStore.getState().catalog.images.map(i => i.id)).toEqual(["b"])
  })

  it("commits a field when Enter is pressed (the field blurs)", () => {
    render(<InfoSection image={image()} />)
    const title = field("Title")
    title.focus()
    fireEvent.change(title, { target: { value: "Pressed" } })
    fireEvent.keyDown(title, { key: "Enter" })
    expect(image().metadata.title).toBe("Pressed")
    fireEvent.keyDown(title, { key: "a" }) // other keys leave the field alone
  })
})

describe("InfoSection — location", () => {
  it("explains the expected format while empty", () => {
    render(<InfoSection image={image()} />)
    expect(field("Location").value).toBe("")
    expect(hint()).toBe("Latitude, longitude in decimal degrees.")
  })

  it("saves a typed location in decimal degrees and calls it manual", () => {
    const { rerender } = render(<InfoSection image={image()} />)
    edit("Location", "-8.409518, 115.188919")
    expect(image().metadata.location).toEqual({ lat: -8.409518, lng: 115.188919 })
    rerender(<InfoSection image={image()} />)
    expect(field("Location").getAttribute("aria-invalid")).toBe("false")
    expect(hint()).toBe("Manually set. Clear the field to restore the camera reading.")
  })

  it("flags text that is not a coordinate pair and saves nothing", () => {
    render(<InfoSection image={image()} />)
    edit("Location", "somewhere nice")
    expect(image().metadata.location).toBeUndefined()
    expect(field("Location").getAttribute("aria-invalid")).toBe("true")
    expect(hint()).toBe("Enter latitude and longitude, e.g. -8.409518, 115.188919")
    edit("Location", "1.5, 2.5") // a good value clears the error
    expect(field("Location").getAttribute("aria-invalid")).toBe("false")
  })

  it("shows the camera's GPS as the starting value and says where it comes from", () => {
    setMeta({}, { gps: { lat: 1.5, lng: -2.25 } })
    render(<InfoSection image={image()} />)
    expect(field("Location").value).toBe("1.500000, -2.250000")
    expect(hint()).toBe("From the camera. Editing overrides it; clearing restores it.")
  })

  it("clearing the field drops the manual override so the camera reading resurfaces", () => {
    setMeta({ location: { lat: 5, lng: 6 } }, { gps: { lat: 1, lng: 2 } })
    render(<InfoSection image={image()} />)
    edit("Location", "   ")
    expect(image().metadata.location).toBeUndefined()
  })

  it("clearing an empty field changes nothing and drops a pending error", () => {
    render(<InfoSection image={image()} />)
    edit("Location", "bad")
    expect(field("Location").getAttribute("aria-invalid")).toBe("true")
    const before = image().metadata
    edit("Location", "")
    expect(field("Location").getAttribute("aria-invalid")).toBe("false")
    expect(image().metadata).toBe(before)
  })

  it("commits the location with Enter", () => {
    render(<InfoSection image={image()} />)
    const loc = field("Location")
    loc.focus()
    fireEvent.change(loc, { target: { value: "3, 4" } })
    fireEvent.keyDown(loc, { key: "Enter" })
    expect(image().metadata.location).toEqual({ lat: 3, lng: 4 })
  })
})
