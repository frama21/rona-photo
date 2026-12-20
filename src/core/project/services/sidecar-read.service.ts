/** The develop sidecars found beside a photo at import (FR-CAT-002 / §4.5). */
import { commit } from "@/core/edit/helpers"
import { hydrateEditSettings } from "@/core/entities/edit-settings"
import {
  isPresetLabel,
  isPv2Raw,
  toColorLabel,
  type ColorLabel,
  type Flag,
  type ImageRecord,
  type Rating
} from "@/core/entities/image-record"
import { hydrateMasks } from "@/core/entities/masks"
import { SIDECAR_FLAGS } from "../constants"
import type { SidecarRules } from "../types"

/**
 * A 0-5 star rating from an untrusted sidecar value.
 * @param value - The stored rating.
 * @returns The rating.
 */
function clampRating(value: unknown): Rating {
  const n = typeof value === "number" ? Math.min(5, Math.max(0, Math.round(value))) : 0
  return n as Rating
}

/**
 * XMP Label ("Blue") → RONA ColorLabel. Only the five standard names are read: any other `xmp:Label` (a custom or
 * localised text from another tool) stays "none", and RONA never writes a hex colour into `xmp:Label`.
 * @param label - The XMP label text.
 * @returns The colour label.
 */
function xmpLabel(label: string | undefined): ColorLabel {
  const l = label?.trim().toLowerCase() ?? ""
  return isPresetLabel(l) ? l : "none"
}

/**
 * Marks a record as edited now.
 * @param record - The photo record (mutated).
 */
function markEdited(record: ImageRecord): void {
  record.processed = true
  record.editedAt = new Date().toISOString()
}

/**
 * Applies a parsed RONA sidecar's fields to a record.
 * @param record - The new photo record (mutated).
 * @param data - The parsed `.rona.json` (app === "RONA").
 * @param newId - Names a mask that has no id.
 */
function applyRonaData(record: ImageRecord, data: Record<string, unknown>, newId: () => string): void {
  record.rating = clampRating(data.rating)
  record.colorLabel = toColorLabel(data.colorLabel)
  if (typeof data.flag === "string" && SIDECAR_FLAGS.has(data.flag)) record.flag = data.flag as Flag
  if (Array.isArray(data.keywords)) record.keywords = data.keywords.filter(k => typeof k === "string")
  if (data.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)) {
    record.metadata = data.metadata as ImageRecord["metadata"]
  }
  // Masks feed the renderer's uniforms — coerce each entry onto per-kind
  // defaults so a crafted sidecar can't inject NaN geometry or a bad shape.
  if (Array.isArray(data.masks)) record.masks = hydrateMasks(data.masks, newId)
  if (data.editSettings) record.editSettings = hydrateEditSettings(data.editSettings)
  markEdited(record)
}

/**
 * Applies a `.rona.json` sidecar.
 * @param record - The new photo record (mutated).
 * @param file - The sidecar.
 * @param rules - The limits.
 * @returns True when it was a readable RONA sidecar (the XMP fallback is then skipped).
 */
async function applyRonaSidecar(record: ImageRecord, file: File, rules: SidecarRules): Promise<boolean> {
  try {
    if (file.size > rules.maxRonaBytes) return false
    const data = JSON.parse(await file.text()) as Record<string, unknown>
    if (!rules.isShallow(data) || data?.app !== "RONA") return false
    applyRonaData(record, data, rules.newId)
    return true
  } catch {
    // corrupt/foreign RONA sidecar — fall through to the XMP fallback
    return false
  }
}

/**
 * Applies a camera-raw `.xmp` sidecar; best-effort, an unreadable one is ignored.
 * @param record - The new photo record (mutated).
 * @param file - The sidecar.
 * @param rules - The limits.
 */
async function applyXmpSidecar(record: ImageRecord, file: File, rules: SidecarRules): Promise<void> {
  try {
    if (file.size > rules.maxXmpBytes) return
    const { parseXmpString, pv2WhiteBalanceFromCrs, cameraProfileFromCrs } = await import("@/core/entities/xmp")
    const { settings, rating, label, unmapped } = parseXmpString(await file.text())
    // A packet with nothing RONA can read (a stray or empty .xmp) must not mark the photo edited
    if (Object.keys(settings).length === 0 && rating === undefined && !label && !unmapped) return
    // PV2 RAW: the XMP absolute Kelvin/tint (or "As Shot") → shifts from this file's as-shot white.
    if (isPv2Raw(record) && record.asShot)
      Object.assign(settings, pv2WhiteBalanceFromCrs(settings, unmapped?.["WhiteBalance"], record.asShot))
    const profile = isPv2Raw(record) ? cameraProfileFromCrs(unmapped?.["CameraProfile"]) : undefined
    if (profile) settings.cameraProfile = { id: profile, amount: 100 }
    record.editSettings = hydrateEditSettings(settings)
    if (rating !== undefined) record.rating = clampRating(rating)
    const color = xmpLabel(label)
    if (color !== "none") record.colorLabel = color
    if (unmapped) record.xmpExtra = unmapped
    markEdited(record)
    // One history entry (SRS-FTR-004): the develop panel shows where these settings came from, and Undo returns to the
    // untouched photo.
    const step = { id: rules.newId(), at: new Date().toISOString() }
    // i18n-ignore: history names are stored project data, English by design
    Object.assign(
      record,
      commit(record, "Imported from XMP", step, { editSettings: record.editSettings, masks: [] })
    )
  } catch {
    // best-effort: ignore an unreadable/malformed sidecar
  }
}

/**
 * Hydrates a freshly-built record from a sibling develop sidecar. A RONA `.rona.json` wins over a camera-raw `.xmp`;
 * both are best-effort — a malformed sidecar never fails the photo's import.
 * @param record - The new photo record (mutated).
 * @param sidecar - The `.rona.json` and/or `.xmp` found next to the photo.
 * @param sidecar.rona - The `.rona.json`.
 * @param sidecar.xmp - The `.xmp`.
 * @param rules - The limits.
 */
export async function applySidecarFiles(
  record: ImageRecord,
  sidecar: { rona?: File; xmp?: File },
  rules: SidecarRules
): Promise<void> {
  // The RONA parse is guarded on its own so a corrupt `.rona.json` still lets
  // a valid sibling `.xmp` be applied (that fallback exists for exactly this).
  if (sidecar.rona && (await applyRonaSidecar(record, sidecar.rona, rules))) return
  if (sidecar.xmp) await applyXmpSidecar(record, sidecar.xmp, rules)
}
