/** What the codec worker does with a job. Each decoder is loaded only by the job that needs it. */

import type { CodecRequest, CodecResult } from "@/core/codecs/decode/types"

/**
 * A high-precision decode at the size asked for, with its 8-bit rendering.
 * @param request - The `decode` job.
 * @returns The reply; `none` when the file needs no such path.
 */
async function decodeJob(request: Extract<CodecRequest, { type: "decode" }>): Promise<CodecResult> {
  const { decodeRaster } = await import("./raster-decode.service")
  const decoded = await decodeRaster(request.buffer, request.format, request.maxDim, request.asStored)
  if (!decoded) return { reply: { type: "none" }, transfer: [] }
  const { raster, fullWidth, fullHeight } = decoded
  const { rasterToDisplay } = await import("../helpers")
  const { displayToRgba8 } = await import("@/core/color/helpers")
  const image = rasterToDisplay(raster, request.maxDim)
  const rgba = displayToRgba8(image)
  const decode = {
    image,
    rgba,
    bits: raster.bits,
    knownColor: raster.color !== undefined,
    fullWidth,
    fullHeight
  }
  return { reply: { type: "display", decode }, transfer: [image.data.buffer as ArrayBuffer, rgba.buffer] }
}

/**
 * Handles one job.
 * @param request - The job.
 * @returns The reply and the buffers to transfer with it; a failure becomes an `error` reply, never a throw.
 */
export async function handleCodecRequest(request: CodecRequest): Promise<CodecResult> {
  try {
    if (request.type === "decode") return await decodeJob(request)
    const { expandDng } = await import("./dng-expand.service")
    const buffer = await expandDng(request.buffer)
    return { reply: { type: "dng", buffer }, transfer: [buffer] }
  } catch (err) {
    return { reply: { type: "error", message: err instanceof Error ? err.message : String(err) }, transfer: [] }
  }
}
