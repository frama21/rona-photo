/**
 * HEIC/HEIF decoding via libheif-js (ADR-0019). Only Safari decodes HEIC natively; everywhere else
 * `createImageBitmap` rejects it, so decodeImageFile falls back to this. Lazy-loaded (~2 MB, WASM
 * inlined) only when a .heic appears; runs on the main thread like the TIFF path.
 */

/** Same pixel budget as TIFF: libheif allocates w·h·4 bytes from the file's declared size. */
const MAX_HEIC_MEGAPIXELS = 512

interface HeifImage {
  get_width(): number
  get_height(): number
  display(target: ImageData, done: (result: ImageData | null) => void): void
  free(): void
}
interface LibHeif {
  HeifDecoder: new () => { decode(buffer: ArrayBuffer | Uint8Array): HeifImage[] }
}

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
