import { isHexColor } from "../../label-color"
import {
  MCP_BAD_LABEL,
  MCP_EXPORT_FORMATS,
  MCP_FLAGS,
  MCP_LABELS,
  MCP_LIST_LIMIT_DEFAULT,
  MCP_LIST_LIMIT_MAX,
  MCP_MAX_PHOTOS
} from "../constants"
import type {
  McpAdjustParams,
  McpApplyPresetParams,
  McpExportParams,
  McpFlag,
  McpLabel,
  McpListPhotosParams,
  McpParsed,
  McpPhotosParams,
  McpSetMarksParams
} from "../types"
import { isObj } from "./mcp-bridge.helpers"

/**
 * A failed check.
 * @param message - What is wrong.
 * @returns The failure.
 */
const bad = <T>(message: string): McpParsed<T> => ({ ok: false, message })

/**
 * Whether a value names a label: a preset, "none", or a canonical hex colour.
 * @param v - The param.
 * @returns True for a label a tool accepts.
 */
export const isMcpLabel = (v: unknown): v is McpLabel =>
  (typeof v === "string" && MCP_LABELS.includes(v)) || isHexColor(v)

/**
 * An optional integer in a range.
 * @param p - The params.
 * @param key - The field.
 * @param lo - The lowest allowed value.
 * @param hi - The highest allowed value.
 * @returns The value (undefined when absent), or a message when it is wrong.
 */
function int(p: Record<string, unknown>, key: string, lo: number, hi: number): number | undefined | string {
  const v = p[key]
  if (v === undefined) return undefined
  return Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
    ? (v as number)
    : `${key} must be an integer from ${lo} to ${hi}`
}

/**
 * An optional string array.
 * @param p - The params.
 * @param key - The field.
 * @param max - The most entries.
 * @param maxLen - The longest entry.
 * @returns The trimmed, non-empty entries, or a message when it is wrong.
 */
function strings(p: Record<string, unknown>, key: string, max: number, maxLen: number): string[] | string {
  const v = p[key]
  if (v === undefined) return []
  if (!Array.isArray(v) || v.length > max || v.some(x => typeof x !== "string" || x.length > maxLen))
    return `${key} must be an array of at most ${max} strings`
  return (v as string[]).map(x => x.trim()).filter(Boolean)
}

/**
 * An optional boolean.
 * @param p - The params.
 * @param key - The field.
 * @returns The value (false when absent), or a message when it is wrong.
 */
function flag(p: Record<string, unknown>, key: string): boolean | string {
  const v = p[key]
  if (v === undefined) return false
  return typeof v === "boolean" ? v : `${key} must be true or false`
}

/**
 * A path inside the project folder: relative, no `..`, no backslash, no drive letter.
 * @param path - The path.
 * @returns True when it cannot leave the folder.
 */
export function isSafeRelativePath(path: string): boolean {
  return (
    path.length > 0 &&
    path.length <= 1024 &&
    !path.startsWith("/") &&
    !/[\\\0]/.test(path) &&
    !/^[a-zA-Z]:/.test(path) &&
    !path.split("/").some(seg => seg === "" || seg === ".." || seg === ".")
  )
}

/**
 * The `photos` field of a call: photo ids or relative paths.
 * @param p - The params.
 * @returns The refs, or a message when the field is wrong.
 */
function photoRefs(p: Record<string, unknown>): string[] | string {
  const v = strings(p, "photos", MCP_MAX_PHOTOS, 1024)
  if (typeof v === "string") return v
  return v.length > 0 ? v : "photos must name at least one photo (id or path)"
}

/**
 * Checks the params of `list_photos`.
 * @param p - The untrusted params.
 * @returns The params, or why they are wrong.
 */
export function parseListPhotos(p: Record<string, unknown>): McpParsed<McpListPhotosParams> {
  const limit = int(p, "limit", 1, MCP_LIST_LIMIT_MAX)
  const offset = int(p, "offset", 0, 1_000_000)
  const minRating = int(p, "min_rating", 0, 5)
  for (const v of [limit, offset, minRating]) if (typeof v === "string") return bad(v)
  if (p.flag !== undefined && !MCP_FLAGS.includes(p.flag as string))
    return bad("flag must be pick, reject or none")
  if (p.label !== undefined && !isMcpLabel(p.label)) return bad(MCP_BAD_LABEL)
  if (p.keyword !== undefined && (typeof p.keyword !== "string" || p.keyword.length > 200))
    return bad("keyword must be a string")
  if (p.has_edits !== undefined && typeof p.has_edits !== "boolean") return bad("has_edits must be true or false")
  return {
    ok: true,
    value: {
      limit: (limit as number | undefined) ?? MCP_LIST_LIMIT_DEFAULT,
      offset: (offset as number | undefined) ?? 0,
      minRating: minRating as number | undefined,
      flag: p.flag as McpFlag | undefined,
      label: p.label as McpLabel | undefined,
      keyword: p.keyword as string | undefined,
      hasEdits: p.has_edits as boolean | undefined
    }
  }
}

/**
 * Checks the params of `get_photo`.
 * @param p - The untrusted params.
 * @returns The photo ref, or why it is wrong.
 */
export function parseGetPhoto(p: Record<string, unknown>): McpParsed<{ photo: string }> {
  return typeof p.photo === "string" && p.photo.length > 0 && p.photo.length <= 1024
    ? { ok: true, value: { photo: p.photo } }
    : bad("photo must be a photo id or a path")
}

/**
 * Checks the params of `set_marks`.
 * @param p - The untrusted params.
 * @returns The params, or why they are wrong.
 */
export function parseSetMarks(p: Record<string, unknown>): McpParsed<McpSetMarksParams> {
  const photos = photoRefs(p)
  const rating = int(p, "rating", 0, 5)
  const add = strings(p, "add_keywords", 50, 200)
  const remove = strings(p, "remove_keywords", 50, 200)
  const dry = flag(p, "dry_run")
  for (const v of [photos, rating, add, remove, dry]) if (typeof v === "string") return bad(v)
  if (p.flag !== undefined && !MCP_FLAGS.includes(p.flag as string))
    return bad("flag must be pick, reject or none")
  if (p.label !== undefined && !isMcpLabel(p.label)) return bad(MCP_BAD_LABEL)
  const value: McpSetMarksParams = {
    photos: photos as string[],
    rating: rating as McpSetMarksParams["rating"],
    label: p.label as McpLabel | undefined,
    flag: p.flag as McpFlag | undefined,
    addKeywords: add as string[],
    removeKeywords: remove as string[],
    dryRun: dry as boolean
  }
  const changes =
    value.rating !== undefined ||
    value.label !== undefined ||
    value.flag !== undefined ||
    value.addKeywords.length > 0 ||
    value.removeKeywords.length > 0
  return changes ? { ok: true, value } : bad("nothing to change: give rating, label, flag or keywords")
}

/**
 * Checks the params that only name photos (`reset_edits`).
 * @param p - The untrusted params.
 * @returns The params, or why they are wrong.
 */
export function parsePhotos(p: Record<string, unknown>): McpParsed<McpPhotosParams> {
  const photos = photoRefs(p)
  const dry = flag(p, "dry_run")
  for (const v of [photos, dry]) if (typeof v === "string") return bad(v)
  return { ok: true, value: { photos: photos as string[], dryRun: dry as boolean } }
}

/**
 * Checks the params of `apply_preset`.
 * @param p - The untrusted params.
 * @returns The params, or why they are wrong.
 */
export function parseApplyPreset(p: Record<string, unknown>): McpParsed<McpApplyPresetParams> {
  const base = parsePhotos(p)
  if (!base.ok) return base
  if (typeof p.preset !== "string" || p.preset.length === 0 || p.preset.length > 200)
    return bad("preset must be a preset id or name")
  return { ok: true, value: { ...base.value, preset: p.preset } }
}

/**
 * Checks the params of `set_adjustments`.
 * @param p - The untrusted params.
 * @returns The params, or why they are wrong.
 */
export function parseAdjust(p: Record<string, unknown>): McpParsed<McpAdjustParams> {
  const base = parsePhotos(p)
  if (!base.ok) return base
  if (!isObj(p.settings) || Object.keys(p.settings).length === 0) return bad("settings must be a non-empty object")
  return { ok: true, value: { ...base.value, settings: p.settings } }
}

/**
 * Checks the params of `export_photos`.
 * @param p - The untrusted params.
 * @returns The params, or why they are wrong.
 */
export function parseExport(p: Record<string, unknown>): McpParsed<McpExportParams> {
  const base = parsePhotos(p)
  if (!base.ok) return base
  const quality = int(p, "quality", 1, 100)
  const longEdge = int(p, "long_edge", 16, 32_000)
  const overwrite = flag(p, "allow_overwrite")
  for (const v of [quality, longEdge, overwrite]) if (typeof v === "string") return bad(v)
  const format = p.format ?? "jpeg"
  if (!MCP_EXPORT_FORMATS.includes(format as string)) return bad("format must be jpeg, png or tiff")
  const target = p.target ?? "next_to_original"
  if (target !== "next_to_original" && target !== "folder") return bad("target must be next_to_original or folder")
  let folder: string | undefined
  if (target === "folder") {
    if (typeof p.folder !== "string" || !isSafeRelativePath(p.folder))
      return bad("folder must be a relative path inside the project folder")
    folder = p.folder
  }
  return {
    ok: true,
    value: {
      ...base.value,
      format: format as McpExportParams["format"],
      quality: quality as number | undefined,
      longEdge: longEdge as number | undefined,
      target,
      folder,
      allowOverwrite: overwrite as boolean
    }
  }
}
