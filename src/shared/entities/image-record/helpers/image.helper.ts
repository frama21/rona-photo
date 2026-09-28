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
