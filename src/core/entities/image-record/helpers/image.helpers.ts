import type { ImageRecord } from "../types"

/**
 * Hamming distance between two 64-bit perceptual hashes (hex strings).
 * @param a - One hash.
 * @param b - The other hash.
 * @returns The number of differing bits (64 when either is missing).
 */
export function phashDistance(a: string, b: string): number {
  if (!a?.length || a.length !== b?.length) return 64
  let dist = 0
  for (let i = 0; i < a.length; i++) {
    let x = Number.parseInt(a[i], 16) ^ Number.parseInt(b[i], 16)
    while (x) {
      dist += x & 1
      x >>= 1
    }
  }
  return dist
}

/**
 * What a photo's file is, for display: its MIME type, or its extension in capitals when the browser gave no type.
 * @param image - The record's MIME type and file name.
 * @returns The type name ("" when there is neither).
 */
export function fileTypeName({ mimeType, fileName }: Pick<ImageRecord, "mimeType" | "fileName">): string {
  if (mimeType && mimeType !== "application/octet-stream") return mimeType
  const dot = fileName.lastIndexOf(".")
  return dot >= 0 ? fileName.slice(dot + 1).toUpperCase() : ""
}

/**
 * The short format name on a photo's badge.
 * @param image - The record's RAW flag, MIME type and file name.
 * @returns `RAW`, the MIME subtype or the extension, in capitals.
 */
export function formatBadge(image: Pick<ImageRecord, "isRaw" | "mimeType" | "fileName">): string {
  if (image.isRaw) return "RAW"
  return (fileTypeName(image).split("/").pop() || "image").toUpperCase()
}

/**
 * Whether a perceptual hash matches one already known: exactly (fast path), or within `maxBits` differing bits.
 * @param hash - The new hash; an empty one never matches.
 * @param known - The hashes already in the catalog.
 * @param maxBits - The most bits that may differ (0 = exact only).
 * @returns True when the hash is a duplicate.
 */
export function isNearDuplicate(hash: string, known: ReadonlySet<string>, maxBits: number): boolean {
  if (!hash) return false
  if (known.has(hash)) return true
  if (maxBits <= 0) return false
  for (const other of known) if (phashDistance(hash, other) <= maxBits) return true
  return false
}
