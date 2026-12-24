import { isDisplayImage } from "@/core/color/helpers"
import type { DisplayImage, LinearImage } from "@/core/color/types"
import { F16, U8 } from "@/core/render/constants"
import { isLinearImage } from "./pv2-input.helpers"

/**
 * Creates and fills the WebGPU source texture: a bitmap/canvas/ImageData as rgba8unorm (sRGB-encoded values), a PV2 linear
 * RAW as rgba16float (linear camera RGB, ADR-0022), a display image as rgba16float (sRGB-encoded values).
 * @param device - The GPU device.
 * @param source - The photo.
 * @returns The texture.
 */
export function createSourceTexture(
  device: GPUDevice,
  source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage | DisplayImage
): GPUTexture {
  const size = [source.width, source.height]
  const tex = device.createTexture({
    size,
    format: isLinearImage(source) || isDisplayImage(source) ? F16 : U8,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
  })
  if (source instanceof ImageData)
    // Raw RGBA8 (tiled export regions): written directly, no canvas upload involved.
    device.queue.writeTexture({ texture: tex }, source.data, { bytesPerRow: source.width * 4 }, size)
  else if (!isLinearImage(source) && !isDisplayImage(source))
    device.queue.copyExternalImageToTexture({ source }, { texture: tex, premultipliedAlpha: true }, size)
  else {
    const data = source.data as Uint16Array<ArrayBuffer>
    device.queue.writeTexture({ texture: tex }, data, { bytesPerRow: source.width * 8 }, size)
  }
  return tex
}
