/** The metadata panel's read-only EXIF and File blocks. */
import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, render, screen } from "@testing-library/react"
import { makeImageRecord } from "@/test/factories"
import { RAW_PROCESS_VERSION } from "@/core/entities/image-record/constants"
import { effectiveLocation } from "../../../components/MetadataPanel/helpers"
import { ExifSection } from "../../../components/MetadataPanel/ExifSection"
import { FileSection } from "../../../components/MetadataPanel/FileSection"

afterEach(cleanup)

/** The text shown beside a row's label. */
const valueOf = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent

describe("ExifSection", () => {
  it("shows the camera data, size and capture details of a photo", () => {
    render(
      <ExifSection
        image={makeImageRecord("a", {
          exif: {
            camera: "Sony A7 IV",
            lens: "FE 35mm",
            focalLength: 35,
            aperture: 2.8,
            shutter: 1 / 250,
            iso: 400,
            colorSpace: "sRGB",
            gps: { lat: -8.409518, lng: 115.188919 }
          },
          fileSize: 2048
        })}
      />
    )
    expect(valueOf("Camera")).toBe("Sony A7 IV")
    expect(valueOf("Lens")).toBe("FE 35mm")
    expect(valueOf("Focal")).toBe("35mm")
    expect(valueOf("Aperture")).toBe("ƒ/2.8")
    expect(valueOf("Shutter")).toBe("1/250s")
    expect(valueOf("ISO")).toBe("400")
    expect(valueOf("Dimensions")).toBe("6000 × 4000")
    expect(valueOf("Megapixels")).toBe("24.0 MP")
    expect(valueOf("Size")).toBe("2.0 KB")
    expect(valueOf("Captured")).toContain("2026")
    expect(valueOf("Color space")).toBe("sRGB")
    expect(valueOf("GPS")).toBe("8.409518° S, 115.188919° E")
  })

  it("reads None for everything the file does not carry", () => {
    render(<ExifSection image={makeImageRecord("a", { captureDate: "" })} />)
    for (const label of [
      "Camera",
      "Lens",
      "Focal",
      "Aperture",
      "Shutter",
      "ISO",
      "Captured",
      "Color space",
      "GPS"
    ])
      expect(valueOf(label)).toBe("None")
  })

  it("names the working space of a camera RAW instead of an embedded profile", () => {
    render(
      <ExifSection
        image={makeImageRecord("a", {
          isRaw: true,
          processVersion: RAW_PROCESS_VERSION,
          exif: { colorSpace: "sRGB" }
        })}
      />
    )
    expect(valueOf("Color space")).toBe("Camera RAW, linear Rec. 2020")
  })

  it("prefers the location the user typed over the camera's GPS", () => {
    const image = makeImageRecord("a", {
      exif: { gps: { lat: 1, lng: 2 } },
      metadata: { location: { lat: 10, lng: 20 } }
    })
    expect(effectiveLocation(image)).toEqual({ lat: 10, lng: 20 })
    render(<ExifSection image={image} />)
    expect(valueOf("GPS")).toBe("10.000000° N, 20.000000° E")
  })
})

describe("FileSection", () => {
  it("shows the name, format badge and path of a plain photo, with no warnings", () => {
    render(<FileSection image={makeImageRecord("trip", { relativePath: "2026/trip.jpg" })} />)
    expect(screen.getByText("trip.jpg").getAttribute("title")).toBe("trip.jpg")
    expect(screen.getByText("JPEG")).toBeInTheDocument()
    expect(screen.getByText("2026/trip.jpg").getAttribute("title")).toBe("2026/trip.jpg")
    expect(screen.queryByText("Source file is missing")).toBeNull()
    expect(screen.queryByText("From")).toBeNull()
  })

  it("badges a RAW file as RAW", () => {
    render(<FileSection image={makeImageRecord("a", { isRaw: true, mimeType: "image/x-raw" })} />)
    expect(screen.queryByText(/camera's preview/)).toBeNull()
    cleanup()
    render(<FileSection image={makeImageRecord("a", { isRaw: true, fromEmbeddedPreview: true })} />)
    expect(screen.getByText(/camera's preview/)).toBeTruthy()
    cleanup()
    render(<FileSection image={makeImageRecord("a", { isRaw: true, mimeType: "image/x-raw" })} />)
    expect(screen.getByText("RAW")).toBeInTheDocument()
  })

  it("warns when the source file is missing", () => {
    render(<FileSection image={makeImageRecord("a", { missing: true })} />)
    expect(screen.getByText("Source file is missing")).toBeInTheDocument()
  })

  it("names the app and file a photo came from, with the full path as a tooltip", () => {
    render(
      <FileSection
        image={makeImageRecord("a", { source: { path: "/shots/raw/IMG_1.cr3", fp: "x", app: "nata-sort" } })}
      />
    )
    const row = screen.getByText("From", { selector: "dt" }).nextElementSibling
    expect(row?.textContent).toBe("IMG_1.cr3 · NATA")
    expect(row?.getAttribute("title")).toBe("/shots/raw/IMG_1.cr3")
  })

  it("falls back to the raw app id for an unknown source app", () => {
    render(
      <FileSection image={makeImageRecord("a", { source: { path: "/x/y.jpg", fp: "x", app: "other-app" } })} />
    )
    expect(screen.getByText("From", { selector: "dt" }).nextElementSibling?.textContent).toBe("y.jpg · other-app")
  })

  it("explains why a photo cannot be shown, using the decode error when there is one", () => {
    const { unmount } = render(<FileSection image={makeImageRecord("a", { unsupported: true })} />)
    expect(screen.getByText("Format not supported by this browser")).toBeInTheDocument()
    unmount()
    render(<FileSection image={makeImageRecord("a", { unsupported: true, decodeError: "Bad header" })} />)
    expect(screen.getByText("Bad header")).toBeInTheDocument()
  })
})
