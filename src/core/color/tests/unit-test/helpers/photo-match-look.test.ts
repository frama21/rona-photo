/** matchPhotoLook end to end: a linear image against a camera preview, with the canvas faked as a block sampler. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import type { PhotoMatch } from "../../../../entities/edit-settings/types/edit-settings.types"
import { GRID_X, GRID_Y, HIST_X, HIST_Y } from "../../../profiles/constants/photo-match.constants"
import { RONA_COLOR } from "../../../profiles/constants/camera-profiles.constants"
import { cameraProfileFor, finishPv2 } from "../../../profiles/helpers/camera-profile.helpers"
import { matchPhotoLook } from "../../../profiles/helpers/photo-match.helpers"
import { applyMat3, cameraToWorking } from "../../../helpers/raw-color.helpers"
import { fromHalf, toHalf } from "../../../helpers/raw-transfer.helpers"
import type { LinearImage, RawColor } from "../../../types"

/** A camera matrix and baseline that both have to be applied for the preview to fit. */
const COLOR: RawColor = {
  camToSrgb: [1.6, -0.4, -0.2, -0.2, 1.4, -0.2, 0, -0.5, 1.5],
  asShotKelvin: 5500,
  asShotTint: 0,
  baselineExposure: 1
}

/** Camera RGB per grid block: a spread of dark, mid and bright colours. */
const blocks = (() => {
  let seed = 7
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
  return Array.from({ length: GRID_X * GRID_Y }, () => {
    const luma = 0.005 + rnd() ** 2 * 0.6
    return [0, 1, 2].map(() => fromHalf(toHalf(luma * (0.6 + 0.8 * rnd())))) as [number, number, number]
  })
})()

/** The same scene as a linear image, two pixels per block side. */
function linear(): LinearImage {
  const data = new Uint16Array(HIST_X * HIST_Y * 4)
  for (let y = 0; y < HIST_Y; y++)
    for (let x = 0; x < HIST_X; x++) {
      const [r, g, b] = blocks[Math.floor(y / 2) * GRID_X + Math.floor(x / 2)]
      data.set([toHalf(r), toHalf(g), toHalf(b), toHalf(1)], (y * HIST_X + x) * 4)
    }
  return { kind: "linear", width: HIST_X, height: HIST_Y, data, color: COLOR }
}

/** The camera preview: the scene rendered through the bundled profile, or a refinement of it. */
function preview(match?: PhotoMatch, width = 1600, height = 900) {
  const profile = cameraProfileFor(RONA_COLOR.id, match)
  const m = cameraToWorking(COLOR)
  const rgb = blocks.map(([r, g, b]) =>
    finishPv2(applyMat3(m, r * 2, g * 2, b * 2), profile, 1).map(v => Math.round(v * 255))
  )
  return { width, height, rgb } as unknown as ImageBitmap & { rgb: number[][] }
}

let hasContext = true
const sizes: number[][] = []

beforeEach(() => {
  hasContext = true
  sizes.length = 0
  stubGlobal("Worker", undefined)
  stubGlobal(
    "OffscreenCanvas",
    class {
      source?: { rgb: number[][] }
      constructor(
        public width: number,
        public height: number
      ) {
        sizes.push([width, height])
      }
      getContext() {
        if (!hasContext) return null
        return {
          drawImage: (src: { rgb: number[][] }) => (this.source = src),
          getImageData: (_x: number, _y: number, w: number, h: number) => {
            const data = new Uint8ClampedArray(w * h * 4)
            for (let y = 0; y < h; y++)
              for (let x = 0; x < w; x++) {
                const block = Math.floor((y * GRID_Y) / h) * GRID_X + Math.floor((x * GRID_X) / w)
                data.set([...this.source!.rgb[block], 255], (y * w + x) * 4)
              }
            return { data }
          }
        }
      }
    }
  )
})
afterEach(() => unstubAllGlobals())

describe("matchPhotoLook", () => {
  it("finds the look of the camera preview", async () => {
    const result = await matchPhotoLook(
      linear(),
      preview({ curve: { contrast: 1.7, pivot: 0.45, white: 1.35 }, saturation: 1.3, sectors: [] })
    )
    expect(result?.match).toBeTruthy()
    expect(result!.before).toBeGreaterThan(2)
    expect(result!.after).toBeLessThan(result!.before * 0.5)
  }, 30_000)

  it("changes nothing when the preview is the bundled rendering of the photo (matrix and baseline applied)", async () => {
    expect(await matchPhotoLook(linear(), preview())).toBeNull()
  }, 30_000)

  it("ignores a preview that shows another framing", async () => {
    expect(await matchPhotoLook(linear(), preview(undefined, 900, 900))).toBeNull()
    expect(sizes).toEqual([])
  })

  it("gives up without a 2D context", async () => {
    hasContext = false
    expect(await matchPhotoLook(linear(), preview())).toBeNull()
  })
})
