import type { ImageRecord } from "@/shared/entities/image-record/types/image-record.types"
import {
  AS_SHOT_KELVIN_RANGE,
  AS_SHOT_TINT_RANGE,
  RAW_PROCESS_VERSION
} from "@/shared/entities/image-record/constants/process-version.constants"

/**
 * Whether a record renders through RAW Process Version 2 (a real camera RAW, not an AI-enhanced TIFF .DNG).
 * @param image - The photo record.
 * @returns True for PV2.
 */
export function isPv2Raw(image: Pick<ImageRecord, "isRaw" | "enhanced" | "processVersion">): boolean {
  return image.processVersion === RAW_PROCESS_VERSION && image.isRaw && !image.enhanced
}

/**
 * Load-time guard and migration for the PV2 fields (ADR-0008: additive, old projects keep opening). Unknown or
 * malformed values are dropped; a camera RAW without a process version is moved to PV2 — the only RAW pipeline
 * since ADR-0022 (its cached pre-PV2 preview is no longer read, so it re-renders on next open).
 * @param image - The stored record (untrusted shape for these fields).
 * @returns The record with sane `processVersion` / `asShot`.
 */
export function hydrateProcessVersion(image: ImageRecord): ImageRecord {
  const out: ImageRecord = { ...image }
  if (out.processVersion !== RAW_PROCESS_VERSION) delete out.processVersion
  if (out.isRaw && !out.enhanced) out.processVersion = RAW_PROCESS_VERSION
  const a = out.asShot as { kelvin?: unknown; tint?: unknown } | undefined
  /**
   * Whether a value is a finite number in a range.
   * @param v - The value.
   * @param range - Inclusive bounds.
   * @returns True when in range.
   */
  const inRange = (v: unknown, range: readonly [number, number]): v is number =>
    typeof v === "number" && Number.isFinite(v) && v >= range[0] && v <= range[1]
  if (a !== undefined && !(a && inRange(a.kelvin, AS_SHOT_KELVIN_RANGE) && inRange(a.tint, AS_SHOT_TINT_RANGE)))
    delete out.asShot
  return out
}
