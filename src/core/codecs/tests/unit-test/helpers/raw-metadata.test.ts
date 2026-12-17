/** LibRaw's metadata as RONA's EXIF. */
import { describe, it, expect } from "bun:test"
import { isJpeg, mapMetadata } from "../../../decode/helpers/raw-metadata.helpers"

const gps = (latref: string | null, longref: string | null, gpsparsed = true) => ({
  latitude: [6, 12, 36],
  longitude: [106, 48, 0],
  latref,
  longref,
  gpsparsed
})

describe("mapMetadata", () => {
  it("maps camera, lens, exposure, orientation and time", () => {
    expect(
      mapMetadata({
        camera_make: " Sony ",
        camera_model: "ILCE-7M4",
        iso_speed: 399.6,
        shutter: 0.004,
        aperture: 2.8,
        focal_len: 35,
        flip: 6,
        lens: { Lens: "FE 35mm" },
        timestamp: 1_700_000_000
      })
    ).toEqual({
      camera: "Sony ILCE-7M4",
      lens: "FE 35mm",
      iso: 400,
      shutter: 0.004,
      aperture: 2.8,
      focalLength: 35,
      orientation: 6,
      dateTime: "2023-11-14T22:13:20.000Z",
      gps: undefined
    })
  })

  it("leaves unset, zero and negative values out", () => {
    const out = mapMetadata({ iso_speed: 0, shutter: -1, aperture: 0, lens: { Lens: "" }, timestamp: 0 })
    expect(Object.values(out).filter(v => v !== undefined)).toEqual([])
    expect(mapMetadata(undefined)).toEqual({})
  })

  it("does not repeat a maker the model already names, and uses whichever name exists", () => {
    expect(mapMetadata({ camera_make: "Canon", camera_model: "Canon EOS R5" }).camera).toBe("Canon EOS R5")
    expect(mapMetadata({ camera_model: "X100" }).camera).toBe("X100")
    expect(mapMetadata({ camera_make: "Leica" }).camera).toBe("Leica")
  })

  it("takes a Date timestamp and drops an invalid one", () => {
    const date = new Date("2024-03-04T05:06:07Z")
    expect(mapMetadata({ timestamp: date }).dateTime).toBe(date.toISOString())
    expect(mapMetadata({ timestamp: new Date("x") }).dateTime).toBeUndefined()
    expect(mapMetadata({ timestamp: -5 }).dateTime).toBeUndefined()
  })

  it("turns degrees, minutes and seconds into signed decimals", () => {
    const south = mapMetadata({ gps_data: gps("S", "E") }).gps!
    expect(south.lat).toBeCloseTo(-6.21)
    expect(south.lng).toBeCloseTo(106.8)
    const west = mapMetadata({ gps_data: gps(null, "W") }).gps!
    expect(west.lat).toBeCloseTo(6.21)
    expect(west.lng).toBeCloseTo(-106.8)
  })

  it("has no position when GPS was not parsed, is missing a side or is not a number", () => {
    expect(mapMetadata({ gps_data: gps("N", "E", false) }).gps).toBeUndefined()
    expect(mapMetadata({ gps_data: { ...gps("N", "E"), latitude: undefined } }).gps).toBeUndefined()
    expect(mapMetadata({ gps_data: { ...gps("N", "E"), longitude: [1, NaN, 0] } }).gps).toBeUndefined()
  })
})

describe("isJpeg", () => {
  it("needs the start-of-image marker and more than a header", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe(true)
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(false)
    expect(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0]))).toBe(false)
  })
})
