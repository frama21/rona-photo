import {
  HEIF_CHANNEL_INTERLEAVED,
  HEIF_CHROMA_RRGGBB_LE,
  HEIF_COLORSPACE_RGB,
  HEIF_NCLX,
  MAX_HEIC_MEGAPIXELS,
  NCLX_PRIMARIES,
  NCLX_TRANSFERS
} from "@/core/codecs/decode/constants"
import type { LibHeif, Raster } from "@/core/codecs/decode/types"
import { iccColorTransform, namedColorTransform } from "@/core/color/helpers"
import type { ColorTransform } from "@/core/color/types"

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
 * Refuses a declared size before libheif allocates the pixels.
 * @param width - Declared width.
 * @param height - Declared height.
 */
function assertHeicSize(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error("HEIC image has no usable dimensions")
  if (width * height > MAX_HEIC_MEGAPIXELS * 1_000_000) {
    throw new Error(`HEIC image too large (${width}×${height} exceeds ${MAX_HEIC_MEGAPIXELS} MP)`)
  }
}

/**
 * Decodes the primary image of a HEIC/HEIF file to 8 bits, after checking its declared size against the pixel budget.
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
    assertHeicSize(width, height)
    const target = new ImageData(width, height)
    const decoded = await new Promise<ImageData>((resolve, reject) =>
      image.display(target, result => (result ? resolve(result) : reject(new Error("HEIC decode failed"))))
    )
    return await createImageBitmap(decoded)
  } finally {
    for (const img of images) img.free()
  }
}

/**
 * The colour space of an image: its ICC profile, else its nclx codes, else sRGB.
 * @param lib - The module.
 * @param handle - The image handle.
 * @param sret - Scratch for a returned error.
 * @param out - Scratch for a returned pointer.
 * @returns The transform, or undefined when not understood (HDR transfer functions included).
 */
function heifColor(lib: LibHeif, handle: number, sret: number, out: number): ColorTransform | null | undefined {
  const size = lib._heif_image_handle_get_raw_color_profile_size(handle)
  if (size > 0) {
    const at = lib._malloc(size)
    try {
      lib._heif_image_handle_get_raw_color_profile(sret, handle, at)
      return iccColorTransform(lib.HEAPU8.slice(at, at + size))
    } finally {
      lib._free(at)
    }
  }
  if (lib._heif_image_handle_get_color_profile_type(handle) >>> 0 !== HEIF_NCLX) return null
  lib._heif_image_handle_get_nclx_color_profile(sret, handle, out)
  const profile = lib.HEAP32[out >> 2]
  if (lib.HEAP32[sret >> 2] !== 0 || !profile) return null
  // struct heif_color_profile_nclx: a version byte, then the primaries and transfer enums.
  const primaries = NCLX_PRIMARIES[lib.HEAP32[(profile >> 2) + 1]] ?? null
  const transfer = NCLX_TRANSFERS[lib.HEAP32[(profile >> 2) + 2]] ?? null
  lib._heif_nclx_color_profile_free(profile)
  return namedColorTransform(primaries, transfer)
}

/**
 * The 10 or 12-bit samples of a HEIF/HIF file's primary image, through libheif's C API (its JS wrapper gives 8 bits).
 * libheif applies the file's rotation and mirroring itself, so the raster needs none.
 * @param bytes - The file's bytes.
 * @returns The raster, or null when the image is 8-bit or in a colour space not understood.
 */
export async function heifRaster(bytes: Uint8Array): Promise<Raster | null> {
  const lib = await loadLibHeif()
  const input = lib._malloc(bytes.length)
  // A heif_error (code, subcode, message) is returned through the first argument; `out` takes one pointer.
  const sret = lib._malloc(16)
  const out = lib._malloc(4)
  let context = 0
  let handle = 0
  let image = 0
  /** Throws when the last call failed. */
  const check = (): void => {
    const code = lib.HEAP32[sret >> 2]
    if (code !== 0) throw new Error(`HEIF decode failed (libheif error ${code}.${lib.HEAP32[(sret >> 2) + 1]})`)
  }
  try {
    if (!input || !sret || !out) throw new Error("HEIF decode ran out of memory")
    lib.HEAPU8.set(bytes, input)
    context = lib._heif_context_alloc()
    lib._heif_context_read_from_memory(sret, context, input, bytes.length, 0)
    check()
    lib._heif_context_get_primary_image_handle(sret, context, out)
    check()
    handle = lib.HEAP32[out >> 2]
    const bits = lib._heif_image_handle_get_luma_bits_per_pixel(handle)
    if (bits <= 8) return null
    assertHeicSize(lib._heif_image_handle_get_width(handle), lib._heif_image_handle_get_height(handle))
    const color = heifColor(lib, handle, sret, out)
    if (color === undefined) return null
    lib._heif_decode_image(sret, handle, out, HEIF_COLORSPACE_RGB, HEIF_CHROMA_RRGGBB_LE, 0)
    check()
    image = lib.HEAP32[out >> 2]
    const width = lib._heif_image_get_width(image, HEIF_CHANNEL_INTERLEAVED)
    const height = lib._heif_image_get_height(image, HEIF_CHANNEL_INTERLEAVED)
    const range = lib._heif_image_get_bits_per_pixel_range(image, HEIF_CHANNEL_INTERLEAVED)
    const plane = lib._heif_image_get_plane_readonly(image, HEIF_CHANNEL_INTERLEAVED, out)
    const stride = lib.HEAP32[out >> 2] / 2
    if (!plane || width <= 0 || height <= 0 || stride < width * 3) throw new Error("HEIF decode gave no pixels")
    const data = new Uint16Array(lib.HEAPU8.buffer, plane, stride * height).slice()
    return {
      width,
      height,
      bits: range,
      channels: 3,
      data,
      stride,
      max: 2 ** range - 1,
      orientation: 1,
      color
    }
  } finally {
    if (image) lib._heif_image_release(image)
    if (handle) lib._heif_image_handle_release(handle)
    if (context) lib._heif_context_free(context)
    for (const pointer of [input, sret, out]) if (pointer) lib._free(pointer)
  }
}
