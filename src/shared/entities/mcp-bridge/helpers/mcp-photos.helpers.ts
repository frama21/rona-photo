import type { McpListPhotosParams, McpPhotoLike } from "../types/mcp-bridge.types"

/**
 * The compact form of a photo that `list_photos` and `get_photo` return (no file contents, no edit settings).
 * @param img - The photo.
 * @param hasEdits - Whether it has been edited.
 * @returns A plain JSON object.
 */
export function summarizePhoto(img: McpPhotoLike, hasEdits: boolean): Record<string, unknown> {
  const e = img.exif
  return {
    id: img.id,
    path: img.relativePath,
    name: img.fileName,
    rating: img.rating,
    label: img.colorLabel,
    flag: img.flag,
    keywords: img.keywords,
    width: img.dimensions.width,
    height: img.dimensions.height,
    captured: img.captureDate,
    camera: e.camera,
    lens: e.lens,
    iso: e.iso,
    aperture: e.aperture,
    shutter: e.shutter,
    focal_length: e.focalLength,
    has_edits: hasEdits,
    missing: img.missing === true,
    source: img.source
  }
}

/**
 * Whether a photo passes the filters of `list_photos`.
 * @param img - The photo.
 * @param f - The filters.
 * @param hasEdits - Whether the photo has been edited.
 * @returns True when it is listed.
 */
export function matchesPhotoFilter(img: McpPhotoLike, f: McpListPhotosParams, hasEdits: boolean): boolean {
  return (
    (f.minRating === undefined || img.rating >= f.minRating) &&
    (f.flag === undefined || img.flag === f.flag) &&
    (f.label === undefined || img.colorLabel === f.label) &&
    (f.keyword === undefined || img.keywords.some(k => k.toLowerCase() === f.keyword?.toLowerCase())) &&
    (f.hasEdits === undefined || hasEdits === f.hasEdits)
  )
}

/**
 * Finds the photos a call names (by id or by relative path).
 * @param images - The project's photos.
 * @param refs - Ids or paths.
 * @returns The photos found, and the refs that matched none.
 */
export function resolvePhotos<T extends McpPhotoLike>(
  images: readonly T[],
  refs: readonly string[]
): { found: T[]; unknown: string[] } {
  const byKey = new Map<string, T>()
  for (const img of images) {
    byKey.set(img.id, img)
    byKey.set(img.relativePath, img)
  }
  const found = new Map<string, T>()
  const unknown: string[] = []
  for (const r of refs) {
    const img = byKey.get(r)
    if (img) found.set(img.id, img)
    else unknown.push(r)
  }
  return { found: [...found.values()], unknown }
}

/**
 * A call's params as they go into the audit log: short, and without file contents (long lists and texts are cut).
 * @param params - The call's params.
 * @returns A compact copy.
 */
export function compactParams(params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) out[k] = v.length > 5 ? [...v.slice(0, 5), `…(${v.length} total)`] : v
    else if (typeof v === "string") out[k] = v.length > 200 ? `${v.slice(0, 200)}…` : v
    else if (typeof v === "object" && v !== null) out[k] = `{${Object.keys(v).slice(0, 20).join(",")}}`
    else out[k] = v
  }
  return out
}
