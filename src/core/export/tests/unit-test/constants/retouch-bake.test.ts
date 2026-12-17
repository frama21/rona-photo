import { describe, expect, it } from "bun:test"
import type { RetouchSpot } from "../../../../entities/edit-settings/types/edit-settings.types"
import type { LinearImage, RawColor } from "../../../../color/types/raw-color.types"
import { IDENTITY_MAT3 } from "../../../../color/constants/raw-color.constants"
import { toHalf } from "../../../../color/helpers/raw-transfer.helpers"
import { applyRetouchLinear } from "../../../../render/helpers/retouch-linear.helpers"
import { bakeRetouchIntoCache } from "../../../services/retouch-bake.service"
import { memoryTileBacking, SourceTileCache } from "../../../services/source-tile-cache.service"
import { spotRegion } from "../../../helpers/spot-region.helpers"
import { SOURCE_TILE } from "../../../constants/export-profile.constants"

const color: RawColor = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }

/**
 * A linear image with a smooth gradient plus texture, spanning several cache blocks.
 * @returns The image.
 */
function gradient(): LinearImage {
  const width = SOURCE_TILE + 90
  const height = 140
  const data = new Uint16Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data[i] = toHalf(x / width)
      data[i + 1] = toHalf(y / height)
      data[i + 2] = toHalf(((x * 31 + y * 17) % 97) / 97)
      data[i + 3] = toHalf(1)
    }
  return { kind: "linear", width, height, data, color }
}

/**
 * A spot in normalised coordinates.
 * @param mode - Clone, heal or red-eye.
 * @param src - Donor centre.
 * @param dst - Destination centre.
 * @returns The spot.
 */
function spot(mode: RetouchSpot["mode"], src: [number, number], dst: [number, number]): RetouchSpot {
  return {
    id: mode,
    mode,
    srcX: src[0],
    srcY: src[1],
    dstX: dst[0],
    dstY: dst[1],
    radius: 0.02,
    feather: 40,
    opacity: 90
  } as RetouchSpot
}

describe("bakeRetouchIntoCache", () => {
  it("matches the full-image bake exactly, across block edges and in order", async () => {
    const img = gradient()
    const edge = SOURCE_TILE / img.width
    const spots = [
      spot("clone", [0.1, 0.5], [edge, 0.5]),
      spot("heal", [edge, 0.5], [0.6, 0.4]),
      spot("heal", [0.99, 0.02], [0.3, 0.9]),
      spot("redeye", [0, 0], [edge, 0.2])
    ]
    const full = applyRetouchLinear(img, spots)

    const cache = new SourceTileCache(img.width, img.height, 8, memoryTileBacking())
    await cache.writeImage(new Uint8Array(img.data.buffer))
    await bakeRetouchIntoCache(cache, spots, color)
    const got = await cache.readRegion({ x: 0, y: 0, width: img.width, height: img.height })
    expect(Array.from(new Uint16Array(got.buffer, got.byteOffset, got.byteLength / 2))).toEqual(
      Array.from(full.data)
    )
  })

  it("bounds each spot's region by its donor and destination", () => {
    const r = spotRegion(spot("clone", [0.1, 0.1], [0.2, 0.1]), 1000, 1000)!
    expect(r).toEqual({ x: 78, y: 78, width: 144, height: 44 })
    expect(spotRegion(spot("redeye", [0, 0], [0.5, 0.5]), 1000, 1000)!.width).toBe(44)
  })
})
