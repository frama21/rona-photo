/**
 * The photos whose RAW could not be decoded in this session, so their embedded preview is used without trying again.
 * A new session starts empty: a fixed decoder or a stronger device gets another go.
 */

const failed = new Set<string>()

/**
 * Remembers that a photo's RAW did not decode.
 * @param photoId - The photo's id; nothing is kept without one.
 */
export function markRawDecodeFailed(photoId: string | undefined): void {
  if (photoId) failed.add(photoId)
}

/**
 * Whether a photo's RAW already failed to decode in this session.
 * @param photoId - The photo's id.
 * @returns True when it must not be tried again.
 */
export function rawDecodeFailed(photoId: string | undefined): boolean {
  return photoId !== undefined && failed.has(photoId)
}
