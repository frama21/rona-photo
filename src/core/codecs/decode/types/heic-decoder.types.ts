interface HeifImage {
  get_width(): number
  get_height(): number
  display(target: ImageData, done: (result: ImageData | null) => void): void
  free(): void
}

/** A function of libheif's C API: numbers and pointers in, a number out (void functions return nothing useful). */
type CFunction = (...args: number[]) => number

/** The C functions the 10/12-bit path calls. */
type HeifCApi = Record<
  | "_malloc"
  | "_free"
  | "_heif_context_alloc"
  | "_heif_context_free"
  | "_heif_context_read_from_memory"
  | "_heif_context_get_primary_image_handle"
  | "_heif_image_handle_release"
  | "_heif_image_handle_get_width"
  | "_heif_image_handle_get_height"
  | "_heif_image_handle_get_luma_bits_per_pixel"
  | "_heif_image_handle_get_raw_color_profile_size"
  | "_heif_image_handle_get_raw_color_profile"
  | "_heif_image_handle_get_color_profile_type"
  | "_heif_image_handle_get_nclx_color_profile"
  | "_heif_nclx_color_profile_free"
  | "_heif_decode_image"
  | "_heif_image_release"
  | "_heif_image_get_width"
  | "_heif_image_get_height"
  | "_heif_image_get_bits_per_pixel_range"
  | "_heif_image_get_plane_readonly",
  CFunction
>

export interface LibHeif extends HeifCApi {
  HeifDecoder: new () => { decode(buffer: ArrayBuffer | Uint8Array): HeifImage[] }
  HEAPU8: Uint8Array<ArrayBuffer>
  HEAP32: Int32Array
}
