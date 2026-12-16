import { U8 } from "@/core/render/constants"
import type { ParsedLUT } from "@/core/render/types"

/**
 * A 1×1 texture bound when a pass has no real 2D input.
 * @param device - The GPU device.
 * @returns The texture.
 */
export function createDummy2D(device: GPUDevice): GPUTexture {
  const tex = device.createTexture({
    size: [1, 1],
    format: U8,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  })
  device.queue.writeTexture({ texture: tex }, new Uint8Array([0, 0, 0, 0]), { bytesPerRow: 4 }, [1, 1])
  return tex
}

/**
 * A 1×1×1 texture bound when there is no LUT.
 * @param device - The GPU device.
 * @returns The texture.
 */
export function createDummy3D(device: GPUDevice): GPUTexture {
  const tex = device.createTexture({
    size: [1, 1, 1],
    dimension: "3d",
    format: U8,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  })
  device.queue.writeTexture(
    { texture: tex },
    new Uint8Array([0, 0, 0, 0]),
    { bytesPerRow: 4, rowsPerImage: 1 },
    [1, 1, 1]
  )
  return tex
}

/**
 * Creates and fills the 3D texture of a LUT.
 * @param device - The GPU device.
 * @param lut - The parsed LUT.
 * @returns The texture.
 */
export function createLutTexture(device: GPUDevice, lut: ParsedLUT): GPUTexture {
  const tex = device.createTexture({
    size: [lut.size, lut.size, lut.size],
    dimension: "3d",
    format: U8,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  })
  // Expand RGB → RGBA for upload.
  const n = lut.size * lut.size * lut.size
  const rgba = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    rgba[i * 4] = lut.data[i * 3]
    rgba[i * 4 + 1] = lut.data[i * 3 + 1]
    rgba[i * 4 + 2] = lut.data[i * 3 + 2]
    rgba[i * 4 + 3] = 255
  }
  device.queue.writeTexture({ texture: tex }, rgba, { bytesPerRow: lut.size * 4, rowsPerImage: lut.size }, [
    lut.size,
    lut.size,
    lut.size
  ])
  return tex
}
