import { MAX_HEIC_MEGAPIXELS } from "@/core/codecs/decode/constants/heic-decoder.constants"
import type { LibHeif } from "@/core/codecs/decode/types/heic-decoder.types"

let libPromise: Promise<LibHeif> | null = null

/**
 * Loads and initialises libheif once.
 * @returns The libheif module.
 */
async function loadLibHeif(): Promise<LibHeif> {
  libPromise ??= import("libheif-js/libheif-wasm/libheif-bundle.mjs").then(async mod => {
    const lib = (mod.default as (opts?: object) => LibHeif & { ready?: Promise<unknown> })()
    await lib.ready
    return lib
  })
  return libPromise
}

/**
 * Decodes the primary image of a HEIC/HEIF file, after checking its declared size against the pixel budget.
 * @param file - The HEIC file.
 * @returns The decoded bitmap.
 */
export async function decodeHeic(file: File): Promise<ImageBitmap> {
  const lib = await loadLibHeif()
  const images = new lib.HeifDecoder().decode(new Uint8Array(await file.arrayBuffer()))
  // libheif lists the primary image first.
  const [image] = images
  try {
    if (!image) throw new Error("No image found in HEIC file")
    const width = image.get_width()
    const height = image.get_height()
    if (width <= 0 || height <= 0) throw new Error("HEIC image has no usable dimensions")
    if (width * height > MAX_HEIC_MEGAPIXELS * 1_000_000) {
      throw new Error(`HEIC image too large (${width}×${height} exceeds ${MAX_HEIC_MEGAPIXELS} MP)`)
    }
    const target = new ImageData(width, height)
    const decoded = await new Promise<ImageData>((resolve, reject) =>
      image.display(target, result => (result ? resolve(result) : reject(new Error("HEIC decode failed"))))
    )
    return await createImageBitmap(decoded)
  } finally {
    for (const img of images) img.free()
  }
}
