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

import { isToneCurveIdentity } from "@/shared/entities/edit-settings"
import type { ImageRecord } from "../types/image-record.types"
import {
  THUMB_ENGINE_VERSION,
  SOURCE_SIG
} from "@/shared/entities/image-record/constants/render-signature.constants"

/**
 * FNV-1a over a string → 8-char base36. Fast, allocation-free, ample here.
 * @param str - The text to hash.
 * @returns The hash in base 36.
 */
export function fnv1a(str: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i) // NOSONAR: FNV-1a over UTF-16 code units; codePointAt would change existing signatures
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/**
 * Whether a detail parameter that scales with the frame (ADR-0049) is in use; only such renders changed look.
 * @param image - The photo record.
 * @returns True for sharpening, clarity, noise reduction, grain or a refined mask.
 */
function usesDetailScale(image: ImageRecord): boolean {
  // Records can be partial (legacy, sidecar, fixtures): a missing field is the default and adds nothing.
  const e = image.editSettings
  return (
    (e?.sharpening?.amount ?? 0) > 0 ||
    (e?.clarity ?? 0) !== 0 ||
    (e?.noiseReduction?.luminance ?? 0) > 0 ||
    (e?.noiseReduction?.color ?? 0) > 0 ||
    (e?.grain?.amount ?? 0) > 0 ||
    (image.masks ?? []).some(m => (m.refineExpand ?? 0) !== 0 || (m.refineSmooth ?? 0) !== 0)
  )
}

/**
 * The settings to sign: without the tone curve while it changes nothing.
 * @param e - The record's settings (may be partial).
 * @returns The same object, or a copy without `toneCurve`.
 */
function withoutIdentityCurve(e: ImageRecord["editSettings"] | undefined): unknown {
  if (!e?.toneCurve || !isToneCurveIdentity(e.toneCurve)) return e
  return { ...e, toneCurve: undefined } // JSON.stringify drops it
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
        // Absent (non-RAW) keeps every existing signature; PV2 RAWs re-sign so their thumbnails rebuild.
        pv: image.processVersion,
        // A straight tone curve (ADR-0052) is left out, so adding the field keeps every existing signature.
        edit: withoutIdentityCurve(image.editSettings),
        masks: image.masks,
        // Only when set, so every existing signature stays: an AI-enhanced .DNG renders from its own source.
        ...(image.enhanced ? { enh: image.enhanced } : {}),
        // Only with a detail parameter in use: these thumbnails now follow Develop's scale (ADR-0049), the rest stay.
        ...(usesDetailScale(image) ? { ds: 1 } : {})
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
