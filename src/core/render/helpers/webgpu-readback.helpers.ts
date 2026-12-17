import { halfToFloat } from "./gpu-codes.helpers"

/**
 * Submits an encoder that drew an rgba8unorm texture and reads that texture back.
 * @param device - The GPU device.
 * @param encoder - The encoder, not yet finished.
 * @param texture - The texture.
 * @param w - Its width.
 * @param h - Its height.
 * @returns The pixels.
 */
export async function readRgba8(
  device: GPUDevice,
  encoder: GPUCommandEncoder,
  texture: GPUTexture,
  w: number,
  h: number
): Promise<ImageData> {
  const bytesPerRow = Math.ceil((w * 4) / 256) * 256
  const readBuffer = device.createBuffer({
    size: bytesPerRow * h,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  })
  encoder.copyTextureToBuffer({ texture }, { buffer: readBuffer, bytesPerRow }, [w, h])
  device.queue.submit([encoder.finish()])
  await readBuffer.mapAsync(GPUMapMode.READ)
  const mapped = new Uint8Array(readBuffer.getMappedRange())
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    out.set(mapped.subarray(y * bytesPerRow, y * bytesPerRow + w * 4), y * w * 4)
  }
  readBuffer.unmap()
  readBuffer.destroy()
  return new ImageData(out, w, h)
}

/**
 * Reads an rgba16float texture back as floats, rows bottom-up (readPixels order).
 * @param device - The GPU device.
 * @param texture - The texture.
 * @param width - Its width.
 * @param height - Its height.
 * @returns RGBA floats.
 */
export async function readHalfFloatRows(
  device: GPUDevice,
  texture: GPUTexture,
  width: number,
  height: number
): Promise<Float32Array> {
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256 // rgba16float = 8 bytes/px
  const readBuffer = device.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  })
  const encoder = device.createCommandEncoder()
  encoder.copyTextureToBuffer({ texture }, { buffer: readBuffer, bytesPerRow }, [width, height])
  device.queue.submit([encoder.finish()])
  await readBuffer.mapAsync(GPUMapMode.READ)
  const mapped = new DataView(readBuffer.getMappedRange())
  const data = new Float32Array(width * height * 4)
  // Flip rows to bottom-up so the encoders (which expect readPixels order) match.
  for (let y = 0; y < height; y++) {
    const srcRow = y * bytesPerRow
    const dstRow = (height - 1 - y) * width * 4
    for (let x = 0; x < width * 4; x++) {
      data[dstRow + x] = halfToFloat(mapped.getUint16(srcRow + x * 2, true))
    }
  }
  readBuffer.unmap()
  readBuffer.destroy()
  return data
}
