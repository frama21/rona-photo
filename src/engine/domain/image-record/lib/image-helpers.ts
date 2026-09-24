import type { ImageRecord } from "../model/types"

/**
 * Hamming distance between two 64-bit perceptual hashes (hex strings).
 * @param a - One hash.
 * @param b - The other hash.
 * @returns The number of differing bits (64 when either is missing).
 */
export function phashDistance(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 64
  let dist = 0
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16)
    while (x) {
      dist += x & 1
      x >>= 1
    }
  }
  return dist
}

/**
 * Suspected duplicate when hashes are within a small Hamming distance.
 * @param a - One photo.
 * @param b - The other photo.
 * @param threshold - Maximum Hamming distance.
 * @returns True when they look like duplicates.
 */
export function isLikelyDuplicate(a: ImageRecord, b: ImageRecord, threshold = 5): boolean {
  return phashDistance(a.phash, b.phash) <= threshold
}

/**
 * The name shown for a photo: its title, or the file name.
 * @param image - The photo.
 * @returns The display name.
 */
export function displayName(image: ImageRecord): string {
  return image.metadata.title || image.fileName
}
