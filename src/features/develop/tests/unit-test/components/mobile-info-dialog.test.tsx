/** The phone's photo-info dialog and the photo details it shows. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { RAW_PROCESS_VERSION } from "@/core/entities/image-record"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "../../../../../test/store-test-utils"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { MobileInfoDialog } from "../../../components/MobileInfoDialog"
import { PhotoInfo } from "../../../components/PhotoInfo"

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
})
afterEach(cleanup)

describe("MobileInfoDialog", () => {
  it("renders nothing while no photo is open", () => {
    useDevelopUiStore.getState().setMobilePhotoInfoOpen(true)
    const { container } = render(<MobileInfoDialog />)
    expect(container.textContent).toBe("")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("stays closed until asked and then shows the info title, histogram switch and photo details", async () => {
    useEditorStore.getState().openInEditor("a")
    render(<MobileInfoDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
    act(() => useDevelopUiStore.getState().setMobilePhotoInfoOpen(true))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Info")).toBeTruthy()
    expect(within(dialog).getByText("Name", { selector: "dt" }).nextElementSibling?.textContent).toBe("a.jpg")
    expect(within(dialog).getByRole("switch", { name: "Show histogram on the photo" })).toBeTruthy()
  })

  it("toggles the on-photo histogram preference with the switch", async () => {
    useEditorStore.getState().openInEditor("a")
    useDevelopUiStore.getState().setMobilePhotoInfoOpen(true)
    render(<MobileInfoDialog />)
    const sw = await screen.findByRole("switch", { name: "Show histogram on the photo" })
    expect(useAppStore.getState().ui.mobileHistogram).toBe(true)
    fireEvent.click(sw)
    expect(useAppStore.getState().ui.mobileHistogram).toBe(false)
  })

  it("closes through Escape and records it in the Develop UI state", async () => {
    useEditorStore.getState().openInEditor("a")
    useDevelopUiStore.getState().setMobilePhotoInfoOpen(true)
    render(<MobileInfoDialog />)
    const dialog = await screen.findByRole("dialog")
    fireEvent.keyDown(dialog, { key: "Escape" })
    expect(useDevelopUiStore.getState().mobilePhotoInfoOpen).toBe(false)
  })
})

describe("PhotoInfo", () => {
  const dd = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent ?? null

  it("shows the file, camera and catalog details of a photo with sparse metadata as placeholders", () => {
    render(<PhotoInfo image={makeImageRecord("a", { mimeType: "" })} />)
    expect(dd("Name")).toBe("a.jpg")
    expect(dd("Dimensions")).toBe("6000 × 4000")
    expect(dd("Keywords")).toBe("None")
    expect(dd("Camera")).toBe("None")
    expect(dd("ISO")).toBe("None")
    expect(dd("GPS")).toBe("None")
    expect(dd("Type")).toBe("JPG")
    expect(screen.queryByText("Note", { selector: "dt" })).toBeNull()
    // No description block and no "From" row without data.
    expect(screen.queryByText("Description")).toBeNull()
    expect(screen.queryByText("From", { selector: "dt" })).toBeNull()
  })

  it("notes a RAW shown from the camera's preview", () => {
    render(<PhotoInfo image={makeImageRecord("a", { fromEmbeddedPreview: true })} />)
    expect(dd("Note")).toContain("Shown from the camera's preview")
  })

  it("lists keywords, EXIF values, the source app, the description and a RAW type", () => {
    const image = makeImageRecord("r", {
      isRaw: true,
      processVersion: RAW_PROCESS_VERSION,
      keywords: ["sea", "dawn"],
      exif: { camera: "Cam X", lens: "50mm", iso: 400, colorSpace: "sRGB", gps: { lat: 10, lng: 20 } },
      metadata: { title: "Shore", caption: "Morning", copyright: "Me", location: { lat: -1.5, lng: -2.5 } },
      source: { path: "/lib/nata/pic.arw", fp: "f", app: "nata-sort" }
    })
    render(<PhotoInfo image={image} />)
    expect(dd("Keywords")).toBe("sea, dawn")
    expect(dd("Type")).toBe("image/jpeg, RAW")
    expect(dd("Camera")).toBe("Cam X")
    expect(dd("ISO")).toBe("400")
    expect(dd("Color space")).toBe("Camera RAW, linear Rec. 2020")
    // The photo's own location wins over the EXIF GPS.
    expect(dd("GPS")).toBe("1.500000° S, 2.500000° W")
    expect(dd("From")).toBe("pic.arw · NATA")
    expect(dd("Title")).toBe("Shore")
    expect(dd("Caption")).toBe("Morning")
    expect(dd("Copyright")).toBe("Me")
  })

  it("falls back to the EXIF position and the EXIF colour space, and names unknown source apps as they are", () => {
    const image = makeImageRecord("e", {
      exif: { colorSpace: "sRGB", gps: { lat: 10, lng: 20 } },
      metadata: { caption: "Only a caption" },
      source: { path: "x/y.jpg", fp: "f", app: "other-app" }
    })
    render(<PhotoInfo image={image} />)
    expect(dd("GPS")).toBe("10.000000° N, 20.000000° E")
    expect(dd("Color space")).toBe("sRGB")
    expect(dd("From")).toBe("y.jpg · other-app")
    expect(dd("Caption")).toBe("Only a caption")
    expect(screen.queryByText("Title", { selector: "dt" })).toBeNull()
    expect(screen.queryByText("Copyright", { selector: "dt" })).toBeNull()
  })
})
