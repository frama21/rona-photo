import type { TiffEntry } from "@/core/codecs/encode/types/tiff-writer.types"

/** Bytes per value of each TIFF field type. */
export const TIFF_TYPE_SIZE: Record<TiffEntry["type"], number> = { 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 }
