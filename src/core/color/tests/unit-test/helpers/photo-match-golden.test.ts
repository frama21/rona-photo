/** The fit's results, captured before the worker and speed work: they must stay bit-identical (ADR-0032). */
import { afterEach, describe, expect, it } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { fitPhotoMatch } from "../../../profiles/helpers/photo-solve.helpers"
import { matchPhotoLook } from "../../../profiles/helpers/photo-match.helpers"
import golden from "./photo-match-golden.json"
import { blockCases, imageCase } from "./photo-match-scenes"

const expected = golden as unknown as Record<string, unknown>

afterEach(() => unstubAllGlobals())

describe("photo match golden values", () => {
  for (const [name, work, target] of blockCases())
    it(
      name,
      async () => {
        expect(JSON.stringify(await fitPhotoMatch(work, target))).toBe(JSON.stringify(expected[name]))
      },
      30_000
    )

  it("linear image", async () => {
    const { linear, samples } = imageCase()
    stubGlobal("Worker", undefined)
    stubGlobal(
      "OffscreenCanvas",
      class {
        constructor(public width: number) {}
        getContext() {
          return { drawImage: () => {}, getImageData: () => ({ data: samples[this.width] }) }
        }
      }
    )
    const found = await matchPhotoLook(linear, { width: 333, height: 187 } as ImageBitmap)
    expect(JSON.stringify(found)).toBe(JSON.stringify(expected["linear image"]))
  }, 30_000)
})
