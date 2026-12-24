/** Largest image a decoder may declare before it is refused (checked before any pixel allocation). */
export const MAX_RASTER_PIXELS = 512_000_000

/** File extensions that go through a raster decoder, by format. */
export const RASTER_FORMATS: Readonly<Record<string, "tiff" | "heif" | "jxl" | "jp2">> = {
  tif: "tiff",
  tiff: "tiff",
  heic: "heif",
  heif: "heif",
  hif: "heif",
  jxl: "jxl",
  jp2: "jp2",
  j2k: "jp2",
  j2c: "jp2"
}
