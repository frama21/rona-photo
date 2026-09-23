import type { MessageKey } from "@shared/i18n"
/** Central configuration constants (PRD §4/§5, TDD Appendix A). */

import { version, name } from "../../../package.json"

export const APP_NAME = name
export const APP_VERSION = version
/** Short git commit hash this build was made from ("unknown" outside a checkout); see vite.config.ts. */
export const APP_COMMIT = typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : "unknown"
export const MAX_CATALOG_SIZE = Number(import.meta.env.VITE_MAX_CATALOG_SIZE ?? 10000)

/** Thumbnail variants generated at import (PRD FR-CAT-002). */
export const THUMBNAIL_SIZES = [
  { name: "sm", maxDimension: 320 },
  { name: "md", maxDimension: 640 },
  { name: "lg", maxDimension: 1280 }
] as const

/** Preview variants for fast viewport rendering. */
export const PREVIEW_SIZES = [{ name: "preview", maxDimension: 1920 }] as const

export const DEFAULT_PREVIEW_RESOLUTION = 1920

/**
 * Long edges offered by Settings ▸ Preview resolution.
 *
 * PRD FR-CAT-002 names a fixed 1920/3840 pair. LUMEN writes one preview per
 * photo at the project's chosen long edge instead of both: the second variant
 * would double import time and preview storage for every catalog, and only a
 * 4K display can tell them apart. 3840 is offered here so that display gets it.
 */
export const PREVIEW_RESOLUTION_CHOICES: ReadonlyArray<{ value: number; labelKey: MessageKey }> = [
  { value: 1280, labelKey: "settings.resolution.1280" },
  { value: 1920, labelKey: "settings.resolution.1920" },
  { value: 2560, labelKey: "settings.resolution.2560" },
  { value: 3840, labelKey: "settings.resolution.3840" }
]

export const HISTORY_LIMIT = 200 // PRD FR-HIS-001
export const AUTOSAVE_DEBOUNCE_MS = 1000 // TDD §4.3
export const UI_PERSIST_DEBOUNCE_MS = 500

/** Formats the browser can typically decode natively or with bundled decoders. */
export const EDITABLE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "avif",
  "tif",
  "tiff",
  "heic",
  "heif"
])

// ponytail: single definition lives in the engine (decoders need it); re-exported so shared/import code keeps its import.
import { RAW_EXTENSIONS } from "@engine/codec/decode/formats"
export { RAW_EXTENSIONS }

export const IMPORTABLE_EXTENSIONS = new Set([...EDITABLE_EXTENSIONS, ...RAW_EXTENSIONS])

export const PROJECT_DB_FILENAME = "project-db.json"
/** Pre-migration copy of the database (SRS-DAT-003); the leading dot keeps the folder one out of the photo scan. */
export const PROJECT_DB_BACKUP_FILENAME = "project-db.v1.bak.json"
export const PROJECT_DB_BACKUP_FOLDER_FILENAME = ".lumen-db.v1.bak"
/**
 * The in-folder database for directory-mode projects (FR-CAT-001). The leading
 * dot is load-bearing: `scanDirectory` skips names starting with '.', so the DB
 * and its `.bak` sibling are never re-imported as photos.
 */
export const PROJECT_DB_FOLDER_FILENAME = ".lumen-db.json"
export const SIDECAR_EXTENSION = ".lumen.json"
// ponytail: single definition lives with the DB builder in the engine; re-exported for Settings/project-service.
export { DB_VERSION } from "@engine/domain/project-db/lib/build"

// ponytail: single definition lives in the engine (hydrateMasks needs it too); re-exported so UI/store code keeps its import.
export { MAX_MASKS_PER_IMAGE } from "@engine/domain/masks"
export const MAX_ZOOM = 16
export const MIN_ZOOM = 0.05

/**
 * Size/depth/count caps enforced *before* parsing untrusted input (SRS-NFR-018, 08-Security.md §7).
 * Numbers marked TBC in the doc are set here to generous-but-bounded values; a genuine sidecar,
 * preset, template or LUT is orders of magnitude smaller than any of these.
 */
export const MAX_XMP_BYTES = 1 * 1024 * 1024
export const MAX_LRTEMPLATE_BYTES = 1 * 1024 * 1024
export const MAX_PRESET_JSON_BYTES = 5 * 1024 * 1024
export const MAX_JSON_DEPTH = 16
export const MAX_LUT_BYTES = 16 * 1024 * 1024
// ponytail: single definition lives in the engine (the LUT parser needs it); re-exported so import code keeps its import.
export { MAX_LUT_CUBE_SIZE } from "@engine/render/lut"
export const MAX_DRAG_DROP_ENTRIES = 50_000
export const MAX_DRAG_DROP_DEPTH = 32

export const EXPORT_DEFAULTS = {
  format: "jpeg" as const,
  bitDepth: 8 as const,
  quality: 85,
  colorSpace: "srgb" as const,
  resizeMode: "original" as const,
  resizeValue: 2048,
  ppi: 240,
  sharpenFor: "screen" as const,
  metadata: "all" as const,
  // Default omits GPS even in "All" mode (SRS-NFR-017); the export dialog offers it as an explicit, warned opt-in.
  includeLocation: false,
  namingTemplate: "{OriginalName}"
}

export const GESTURE_CONFIG = {
  minSwipeDistance: 50,
  maxTapDuration: 300,
  maxTapMovement: 10,
  doubleTapDelay: 300,
  longPressDelay: 500,
  pinchThreshold: 0.1,
  rotationThreshold: 15
} as const
