/**
 * Shared bitmaps: a cache may drop one that the viewer, a preview render or an AI run still reads. Whoever reads a
 * bitmap across an `await` holds it; whoever owns it closes it here, which waits for the last hold.
 */

const holds = new WeakMap<ImageBitmap, number>()
/** Dropped by their owner while held: closed by the last release. */
const dropped = new WeakSet<ImageBitmap>()

/**
 * Keeps a bitmap open until the returned function is called.
 * @param bitmap - The bitmap about to be read.
 * @returns Releases the hold (calling it again does nothing).
 */
export function holdBitmap(bitmap: ImageBitmap): () => void {
  holds.set(bitmap, (holds.get(bitmap) ?? 0) + 1)
  let held = true
  return () => {
    if (!held) return
    held = false
    const left = (holds.get(bitmap) ?? 1) - 1
    if (left > 0) {
      holds.set(bitmap, left)
      return
    }
    holds.delete(bitmap)
    if (dropped.has(bitmap)) bitmap.close()
  }
}

/**
 * Frees a bitmap: at once when nobody holds it, otherwise when the last hold is released.
 * @param bitmap - The bitmap its owner no longer needs.
 */
export function closeBitmap(bitmap: ImageBitmap): void {
  if (holds.has(bitmap)) dropped.add(bitmap)
  else bitmap.close()
}
