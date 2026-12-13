import type { ByteSink, EncodeMeta, StreamingEncoder } from "@/core/codecs/encode/types/streaming-encoder.types"
import { pngChunk, pngScanlines } from "@/core/codecs/encode/helpers/png-chunk.helpers"
import { writeU32 } from "@/core/helpers"

/**
 * zlib-compresses a small buffer in one go (the iCCP profile).
 * @param bytes - The bytes.
 * @returns The compressed bytes.
 */
async function deflateAll(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BufferSource]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * A row-streaming PNG writer (desktop only): scanlines go through a native `CompressionStream('deflate')` and every
 * compressed chunk becomes its own IDAT as soon as it appears, so neither the raw nor the compressed image is ever
 * held whole. RGB, 8- or 16-bit; pHYs, iCCP and eXIf as the previous encoder wrote them.
 * @param sink - Where the bytes go.
 * @returns The encoder.
 */
export function createPngEncoder(sink: ByteSink): StreamingEncoder {
  let meta: EncodeMeta | null = null
  let writer: WritableStreamDefaultWriter<BufferSource> | null = null
  let pump: Promise<void> | null = null
  return {
    async begin(m) {
      if (typeof CompressionStream === "undefined") throw new Error("png: CompressionStream unavailable")
      meta = m
      const ihdr = new Uint8Array(13)
      writeU32(ihdr, 0, m.width)
      writeU32(ihdr, 4, m.height)
      ihdr.set([m.bitDepth, 2, 0, 0, 0], 8) // RGB, deflate, filter method 0, no interlace
      const head = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk("IHDR", ihdr)]
      if (m.ppi > 0) {
        const phys = new Uint8Array(9)
        const ppm = Math.round(m.ppi / 0.0254)
        writeU32(phys, 0, ppm)
        writeU32(phys, 4, ppm)
        phys[8] = 1 // metre
        head.push(pngChunk("pHYs", phys))
      }
      if (m.icc) {
        const name = new TextEncoder().encode("ICC Profile")
        const z = await deflateAll(m.icc)
        const data = new Uint8Array(name.length + 2 + z.length)
        data.set(name, 0) // then NUL separator and compression method 0
        data.set(z, name.length + 2)
        head.push(pngChunk("iCCP", data))
      }
      if (m.exifTiff) head.push(pngChunk("eXIf", m.exifTiff))
      for (const c of head) await sink.write(c)
      const cs = new CompressionStream("deflate")
      writer = cs.writable.getWriter()
      const reader = cs.readable.getReader()
      pump = (async () => {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) return
          await sink.write(pngChunk("IDAT", value))
        }
      })()
    },
    async writeRows(rows, rowCount) {
      if (!meta || !writer) throw new Error("png: begin first")
      await writer.write(pngScanlines(rows, meta.width, rowCount, meta.bitDepth) as BufferSource)
    },
    async finish() {
      if (!writer || !pump) throw new Error("png: begin first")
      await writer.close()
      await pump
      await sink.write(pngChunk("IEND", new Uint8Array(0)))
      return sink.close()
    },
    async abort() {
      await writer?.abort().catch(() => undefined)
      await pump?.catch(() => undefined)
      writer = null
      await sink.abort()
    }
  }
}
