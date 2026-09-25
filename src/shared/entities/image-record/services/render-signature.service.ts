/**
 * A short, stable fingerprint of everything that changes an image's rendered
 * pixels — the trigger that keeps grid/filmstrip/compare thumbnails in step
 * with the Develop render.
 *
 * It is derived from the ImageRecord itself, NOT intercepted at each edit site.
 * That is the whole point: batch paths like `syncSettings` and
 * `matchTotalExposures` mutate `editSettings` directly and never run the
 * editor's writeBack, so any trigger hooked to an edit action would silently
 * miss a 500-image Auto-Sync. A record-derived signature cannot miss a mutation
 * path, because immer hands every touched record a fresh identity that the five
 * thumbnail consumers already hold as a prop.
 */
import type { ImageRecord } from "../types/image-record.types"

/**
 * Bump when a shader/engine change alters output for unchanged settings, to
 * force every cached thumbnail to lazily rebuild.
 */
const THUMB_ENGINE_VERSION = 1

/**
 * The sentinel for "the stored thumbnail already matches" — i.e. a non-RAW
 * photo with no edits, whose import thumbnail was decoded from the same pixels
 * Develop starts from. It maps to the legacy `${id}.jpg` filename, so existing
 * catalogs need no migration.
 */
export const SOURCE_SIG = "0"

/**
 * FNV-1a over a string → 8-char base36. Fast, allocation-free, ample here.
 * @param str - The text to hash.
 * @returns The hash in base 36.
 */
function fnv1a(str: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

const cache = new WeakMap<ImageRecord, string>()

/**
 * The signature of the pixels this record would render to.
 *
 * A non-RAW, never-edited photo returns SOURCE_SIG — its import thumbnail is
 * already correct. Every RAW is signed even when unedited, because its import
 * thumbnail is the camera's embedded JPEG (a baked-in tone curve) while Develop
 * shows the LibRaw demosaic — the two disagree before any adjustment.
 *
 * `previewResolution` is deliberately excluded: it changes preview *size*, not
 * the rendered *look*, and a thumbnail is downscaled past it either way.
 * @param image - The photo record.
 * @returns The render signature.
 */
export function renderSignature(image: ImageRecord): string {
  const memoized = cache.get(image)
  if (memoized !== undefined) return memoized

  let sig: string
  if (!image.processed && !image.isRaw) {
    sig = SOURCE_SIG
  } else {
    sig = fnv1a(
      JSON.stringify({
        v: THUMB_ENGINE_VERSION,
        raw: image.isRaw,
        edit: image.editSettings,
        masks: image.masks
      })
    )
  }
  cache.set(image, sig)
  return sig
}

/**
 * Whether the thumbnail on disk (its recorded sig) is behind the record.
 * @param image - The photo record.
 * @param storedSig - The signature recorded with its thumbnail.
 * @returns True when the thumbnail must be regenerated.
 */
export function isThumbStale(image: ImageRecord, storedSig: string | undefined): boolean {
  return renderSignature(image) !== (storedSig ?? SOURCE_SIG)
}

/**
 * The thumbnail filename for a generation. The SOURCE generation keeps the
 * legacy `${id}.jpg`, so a reset-to-zero photo instantly re-resolves its
 * import thumbnail with no regeneration.
 * @param id - The photo id.
 * @param sig - The render signature.
 * @returns The thumbnail file name.
 */
export function displayThumbName(id: string, sig: string): string {
  return sig === SOURCE_SIG ? `${id}.jpg` : `${id}.${sig}.jpg`
}
