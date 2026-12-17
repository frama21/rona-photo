/** The tag shapes exifreader can hand back that no file built by our own writer produces. */
import "@/test/node-env"
import { describe, it, expect, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { extractExif } from "../../../exif/helpers/extract-exif.helpers"

const reader = { load: vi.fn() }
await mockModule("exifreader/core", () => ({ createReader: () => reader }))

const read = (tags: Record<string, { description?: string; value?: unknown }>) => {
  reader.load.mockResolvedValueOnce(tags)
  return extractExif(new File([], "a.jpg"))
}

describe("extractExif tag parsing", () => {
  it.each([
    [{ value: 0.5, description: "1/2" }, 0.5],
    [{ description: "1/250" }, 1 / 250],
    [{ value: [1, 0], description: "1/8" }, 1 / 8],
    [{ description: "2.5" }, 2.5],
    [{ description: "1/0" }, undefined],
    [{ description: "a/b" }, undefined]
  ])("reads exposure time %j as %s seconds", async (tag, seconds) => {
    expect((await read({ ExposureTime: tag })).shutter).toBe(seconds)
  })

  it("takes DateTime when there is no original date, and drops unreadable dates", async () => {
    const local = new Date(2024, 2, 4, 5, 6, 7).toISOString()
    expect((await read({ DateTime: { description: "2024:03:04 05:06:07" } })).dateTime).toBe(local)
    expect((await read({ DateTime: { description: "yesterday" } })).dateTime).toBeUndefined()
    expect((await read({ DateTime: { description: "2024:13:40 05:06:07" } })).dateTime).toBeUndefined()
  })

  it("has no resolution without a readable XResolution", async () => {
    expect((await read({ XResolution: { description: "none" } })).ppi).toBeUndefined()
    expect((await read({ XResolution: { value: [300, 0] } })).ppi).toBeUndefined()
  })

  it.each([
    [[300, 1], 2, 300],
    [[118, 1], 3, 300],
    ["96", undefined, 96]
  ])("reads XResolution %j in unit %s as %i pixels per inch", async (value, unit, ppi) => {
    expect((await read({ XResolution: { value }, ResolutionUnit: { value: unit } })).ppi).toBe(ppi)
  })

  it("is empty when the file cannot be parsed", async () => {
    reader.load.mockRejectedValueOnce(new Error("Invalid image format"))
    expect(await extractExif(new File([], "a.jpg"))).toEqual({})
  })
})
