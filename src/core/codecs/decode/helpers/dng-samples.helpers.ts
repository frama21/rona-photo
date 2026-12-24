/** Places decoded tiles into the image and undoes DNG's row and column interleaving. */

import type { DngDecodedBlock, DngImage } from "@/core/codecs/decode/types"

/**
 * Copies one decoded tile or strip into the image, dropping what lies past the right and bottom edges.
 * @param target - The whole image, samples interleaved.
 * @param image - The image layout.
 * @param index - The block's number, row by row.
 * @param block - The decoded samples; the full tile or only its part inside the image.
 */
export function placeBlock(
  target: Uint16Array | Float32Array,
  image: DngImage,
  index: number,
  block: DngDecodedBlock
): void {
  const { width, height, samples, blockWidth, blockHeight } = image
  const across = Math.ceil(width / blockWidth)
  const x = (index % across) * blockWidth
  const y = Math.floor(index / across) * blockHeight
  const columns = Math.min(blockWidth, width - x)
  const rows = Math.min(blockHeight, height - y)
  if (
    (block.width !== blockWidth && block.width !== columns) ||
    (block.height !== blockHeight && block.height !== rows) ||
    block.data.length !== block.width * block.height * samples
  )
    throw new Error("Damaged DNG: a decoded tile has the wrong size")
  for (let row = 0; row < rows; row++) {
    const from = row * block.width * samples
    target.set(block.data.subarray(from, from + columns * samples), ((y + row) * width + x) * samples)
  }
}

/**
 * For each stored position, the position it has in the image: the fields (every `factor`th line) are stored one after
 * another.
 * @param size - Lines in the image.
 * @param factor - Number of fields.
 * @returns The image line of each stored line.
 */
function fieldOrder(size: number, factor: number): number[] {
  const order: number[] = []
  for (let field = 0; field < factor; field++) for (let i = field; i < size; i += factor) order.push(i)
  return order
}

/**
 * Writes the interleaved image in its normal order.
 * @param stored - The image as decoded.
 * @param target - The image to fill, the same size.
 * @param image - The image layout.
 */
export function deinterleave(
  stored: Uint16Array | Float32Array,
  target: Uint16Array | Float32Array,
  image: DngImage
): void {
  const { width, height, samples } = image
  const columns = fieldOrder(width, image.columnInterleave)
  fieldOrder(height, image.rowInterleave).forEach((toRow, row) => {
    const from = row * width * samples
    const to = toRow * width * samples
    columns.forEach((toColumn, column) => {
      for (let c = 0; c < samples; c++) target[to + toColumn * samples + c] = stored[from + column * samples + c]
    })
  })
}
