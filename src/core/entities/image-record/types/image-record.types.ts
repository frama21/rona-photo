import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import type { HexColor, PresetLabel } from "@/core/entities/label-color"

export interface ExifData {
  camera?: string
  lens?: string
  iso?: number
  aperture?: number
  /** Shutter speed in seconds. */
  shutter?: number
  focalLength?: number
  dateTime?: string
  colorSpace?: string
  orientation?: number
  gps?: { lat: number; lng: number }
  /** Pixels per inch recorded in the file (XResolution); exports keep it (absent → FALLBACK_PPI). */
  ppi?: number
}

/** A photo's colour label: none, one of the five presets, or a custom colour as canonical hex (`#rrggbb`, lowercase). */
export type ColorLabel = "none" | PresetLabel | HexColor
/** What the label filter and a smart rule match: a preset, none, or `custom` for any hex colour. */
export type LabelFilter = "none" | PresetLabel | "custom"
export type Flag = "none" | "pick" | "reject"
export type Rating = 0 | 1 | 2 | 3 | 4 | 5

/** Which AI enhancement was baked into an image (see FR-AI-004/005). */
export type EnhancementType = "denoise" | "superres"

/**
 * Records that an image is the .DNG output of an AI enhancement — the source
 * pixels plus one AI op (denoise OR super-resolution) baked in. Drives the
 * "Enhanced" badge and keeps a trail back to the original.
 */
export interface EnhancementInfo {
  type: EnhancementType
  /** Denoise strength 0–100 (type === "denoise"). */
  strength?: number
  /** Super-resolution factor (type === "superres"). */
  scale?: 2 | 4
  /** Id of the image this was enhanced from. */
  sourceId: string
  /** ISO timestamp of the enhancement. */
  at: string
}

export interface HistoryState {
  id: string
  label: string
  at: string // ISO timestamp
  settings: EditSettings
  masks: Mask[]
}

export interface Snapshot {
  id: string
  name: string
  createdAt: string
  settings: EditSettings
  masks: Mask[]
}

export interface EditableMetadata {
  title?: string
  caption?: string
  copyright?: string
  /**
   * Overrides `exif.gps` (PRD FR-META-004 "Location (GPS)"). Kept separate so
   * the camera's own reading is never destroyed — clearing the override brings
   * it straight back.
   */
  location?: { lat: number; lng: number }
}

export interface ImageRecord {
  id: string // UUID v4
  fileName: string
  relativePath: string
  fileSize: number
  mimeType: string
  dimensions: { width: number; height: number }
  captureDate: string
  importDate: string
  exif: ExifData
  rating: Rating
  colorLabel: ColorLabel
  flag: Flag
  keywords: string[]
  /** Where this file came from, read from its catalog entry (E3-5): the source's path and fingerprint, and the app. */
  source?: { path: string; fp: string; app: string }
  metadata: EditableMetadata
  editSettings: EditSettings
  masks: Mask[]
  snapshots: Snapshot[]
  history: HistoryState[]
  /** Index into history representing the current state (-1 = at initial import state). */
  historyIndex: number
  /** Perceptual hash (aHash, 16 hex chars) for duplicate detection. */
  phash: string
  /** RAW files are cataloged but not decodable until the WASM decoder ships (Phase 3). */
  isRaw: boolean
  /** Decoding failed or format unsupported by this browser. */
  unsupported: boolean
  /** Human-readable reason the decode failed (set with `unsupported`). */
  decodeError?: string
  /** Why the decode failed — drives the wording/icon shown to the user. */
  decodeErrorKind?: "raw" | "undecodable"
  /** Source file no longer found (external deletion). */
  missing: boolean
  /** Has been edited at least once. */
  processed: boolean
  /** ISO timestamp of the last edit; absent until the photo is first edited. */
  editedAt?: string
  /** Present when this image is an AI-enhanced .DNG (denoise / super-resolution). */
  enhanced?: EnhancementInfo
  /**
   * Verbatim camera-raw crs:* keys RONA doesn't model, captured from a `.xmp`
   * sidecar at import, re-emitted on write so a round-trip stays non-lossy.
   */
  xmpExtra?: Record<string, string>
  /**
   * RAW Process Version (ADR-0022). 2 = the linear, scene-referred RAW pipeline (Temp 5500 / Tint 0 = As Shot);
   * absent = the display-referred path every non-RAW photo uses.
   */
  processVersion?: 2
  /** PV2 RAW: the file's as-shot white, for the Temp/Tint display and XMP. Filled at import or on first decode. */
  asShot?: { kelvin: number; tint: number }
  /**
   * PV2 RAW: the version of the colour match to the camera preview last tried (ADR-0032), so it is not tried at every
   * open. A record below `PHOTO_MATCH_VERSION` (or with the earlier `photoMatchTried` flag only) is fitted once more.
   */
  photoMatchVersion?: number
  /** RAW whose data could not be decoded on the device: shown, edited and exported from the camera's embedded JPEG. */
  fromEmbeddedPreview?: boolean
  /** TIFF imported with its Orientation and ICC profile applied. Without it, an older import keeps its look. */
  tiffManaged?: boolean
}
