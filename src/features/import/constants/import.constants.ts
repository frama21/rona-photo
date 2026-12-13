import { RAW_EXTENSIONS } from "@/core/codecs/decode/constants/formats.constants"

/**
 * What the file picker offers: every image the browser knows plus every RAW LibRaw decodes (from the one format
 * table, so the picker cannot drift from the decoder), TIFF and HEIC.
 */
export const ACCEPT = [
  "image/*",
  ...[...RAW_EXTENSIONS].map(ext => `.${ext}`),
  ".tif",
  ".tiff",
  ".heic",
  ".heif"
].join(",")
