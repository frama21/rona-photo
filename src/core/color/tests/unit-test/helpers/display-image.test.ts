/** A display image's 8-bit rendering and its preview cache. */
import "@/test/node-env"
import { describe, it, expect } from "bun:test"
import { LINEAR_CACHE_MAGIC_V2 } from "../../../constants"
import { decodeDisplayCache, encodeDisplayCache } from "../../../helpers/display-cache-codec.helpers"
import { displayToRgba8, isDisplayImage } from "../../../helpers/display-image.helpers"
import { decodeLinearCache } from "../../../helpers/linear-cache-codec.helpers"
import { toHalf } from "../../../helpers/raw-transfer.helpers"
import type { DisplayImage } from "../../../types"

const image: DisplayImage = {
  kind: "display",
  width: 2,
  height: 1,
  data: new Uint16Array([toHalf(0), toHalf(0.5), toHalf(1), toHalf(1), toHalf(1.2), toHalf(0.25), 0, toHalf(1)])
}

describe("display image", () => {
  it("is told apart from other sources", () => {
    expect(isDisplayImage(image)).toBe(true)
    for (const other of [null, 3, {}, { kind: "linear" }]) expect(isDisplayImage(other)).toBe(false)
  })

  it("renders to 8 bits, clamping what overshoots", () => {
    expect([...displayToRgba8(image)]).toEqual([0, 128, 255, 255, 255, 64, 0, 255])
  })

  it("round-trips through the cache, and the linear reader leaves it alone", async () => {
    const blob = await encodeDisplayCache(image)
    const buffer = await blob.arrayBuffer()
    expect(await decodeDisplayCache(buffer)).toEqual(image)
    expect(await decodeLinearCache(buffer)).toBeNull()
  })

  it.each([
    ["another file", "nonsense-nonsense"],
    ["a header past the end", LINEAR_CACHE_MAGIC_V2 + "\xff\x00\x00\x00"],
    ["a broken header", LINEAR_CACHE_MAGIC_V2 + "\x02\x00\x00\x00{]"],
    ["a linear cache", LINEAR_CACHE_MAGIC_V2 + '\x11\x00\x00\x00{"kind":"linear"}'],
    ["a truncated body", LINEAR_CACHE_MAGIC_V2 + '\x25\x00\x00\x00{"kind":"display","width":2,"height":1}  ']
  ])("reads %s as nothing", async (_why, content) => {
    const bytes = Uint8Array.from(content, c => c.charCodeAt(0))
    expect(await decodeDisplayCache(bytes.buffer)).toBeNull()
  })
})
