import type { ImageRecord } from "../model/types"

/** Hamming distance between two 64-bit perceptual hashes (hex strings). */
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

/** Suspected duplicate when hashes are within a small Hamming distance. */
export function isLikelyDuplicate(a: ImageRecord, b: ImageRecord, threshold = 5): boolean {
  return phashDistance(a.phash, b.phash) <= threshold
}

export function displayName(image: ImageRecord): string {
  return image.metadata.title || image.fileName
}
