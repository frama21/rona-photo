import { describe, it, expect, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { createLinearHandler } from "../../../decode/helpers"
import { decodeLinearCacheOffThread, encodeLinearCacheOffThread, toLinearInWorker } from "../../../decode/services"
import {
  buildLibRawLinearLut,
  buildLinearImage,
  decodeLinearCache,
  encodeLinearCache
} from "../../../../color/helpers"
import { IDENTITY_MAT3 } from "../../../../color/constants"
import type { RawColor } from "../../../../color/types"

const COLOR: RawColor = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }

/** A deterministic pseudo-random 16-bit RGB image. */
function noise(w: number, h: number): Uint16Array {
  const px = new Uint16Array(w * h * 3)
  let s = 4242
  for (let i = 0; i < px.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    px[i] = s & 0xffff
  }
  return px
}

/** @returns The bytes of a blob. */
async function bytesOf(b: Blob): Promise<number[]> {
  return Array.from(new Uint8Array(await b.arrayBuffer()))
}

afterEach(() => unstubAllGlobals())

describe("createLinearHandler", () => {
  const handle = createLinearHandler()
  const lut = buildLibRawLinearLut()

  it("to-linear equals the main-thread conversion bit for bit and transfers the result buffer", async () => {
    for (const maxDim of [undefined, 30]) {
      const data = noise(53, 41)
      const want = buildLinearImage(data, 53, 41, 3, lut, COLOR, maxDim)
      const { reply, transfer } = await handle({
        type: "to-linear",
        id: 7,
        data,
        width: 53,
        height: 41,
        colors: 3,
        color: COLOR,
        maxDim
      })
      if (reply.type !== "linear" || !reply.image) throw new Error("no image")
      expect(reply.id).toBe(7)
      expect(Array.from(reply.image.data)).toEqual(Array.from(want.data))
      expect([reply.image.width, reply.image.height]).toEqual([want.width, want.height])
      expect(transfer).toEqual([reply.image.data.buffer])
    }
  })

  it("encode-cache bytes equal the main-thread encoder, and decode-cache reads them back", async () => {
    const img = buildLinearImage(noise(37, 29), 37, 29, 3, lut, COLOR)
    const meta = { source: "ahd" as const, fullW: 74, fullH: 58 }
    const enc = await handle({ type: "encode-cache", id: 1, image: img, meta })
    if (enc.reply.type !== "cache") throw new Error("no blob")
    expect(await bytesOf(enc.reply.blob)).toEqual(await bytesOf(await encodeLinearCache(img, meta)))
    const buffer = await enc.reply.blob.arrayBuffer()
    const dec = await handle({ type: "decode-cache", id: 2, buffer })
    if (dec.reply.type !== "linear" || !dec.reply.image) throw new Error("no image")
    const direct = await decodeLinearCache(buffer)
    expect(Array.from(dec.reply.image.data)).toEqual(Array.from(direct!.data))
    expect(Array.from(dec.reply.image.data)).toEqual(Array.from(img.data))
    expect(dec.transfer).toEqual([dec.reply.image.data.buffer])
  })

  it("answers a bad request with an error reply, and a bad cache with a null image", async () => {
    const bad = await handle({
      type: "to-linear",
      id: 3,
      data: new Uint16Array(3),
      width: 5,
      height: 5,
      colors: 3,
      color: COLOR
    })
    expect(bad.reply.type).toBe("error")
    const miss = await handle({ type: "decode-cache", id: 4, buffer: new ArrayBuffer(8) })
    expect(miss.reply).toEqual({ type: "linear", id: 4, image: null })
  })
})

describe("linear worker client without a Worker", () => {
  it("falls back to the main thread", async () => {
    stubGlobal("Worker", undefined)
    const px = { data: noise(8, 8), width: 8, height: 8, colors: 3 }
    expect(await toLinearInWorker(px, COLOR)).toBeNull()
    const img = buildLinearImage(noise(11, 7), 11, 7, 3, buildLibRawLinearLut(), COLOR)
    const blob = await encodeLinearCacheOffThread(img, { source: "half" })
    expect(await bytesOf(blob)).toEqual(await bytesOf(await encodeLinearCache(img, { source: "half" })))
    const back = await decodeLinearCacheOffThread(await blob.arrayBuffer())
    expect(Array.from(back!.data)).toEqual(Array.from(img.data))
  })
})
