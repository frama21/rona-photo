/**
 * Synthetic catalog seeding for the 10k stress test (PRD Phase 4).
 * Dev-only utility (never in a production build — SRS-ARC-010, `pnpm check:dist`): generates ImageRecords with realistic randomized
 * metadata plus a handful of shared tiny thumbnails so the grid renders.
 */
import { useAppStore } from "@/app/stores"
import { storage } from "@/core/storage/services/storage.service"
import { uuid } from "@/shared/helpers/uuid.helper"
import { createDefaultEditSettings } from "@/shared/entities/edit-settings"
import {
  COLOR_LABELS,
  type ExifData,
  type Flag,
  type ImageRecord,
  type Rating
} from "@/shared/entities/image-record"

const BATCH_SIZE = 500
/** Above this count, only the first THUMB_LIMIT records get thumbnails. */
const THUMB_SKIP_THRESHOLD = 2000
const THUMB_LIMIT = 200
const HUE_BUCKETS = 8
const THUMB_DIMENSION = 64
const TWO_YEARS_MS = 2 * 365 * 24 * 60 * 60 * 1000

const CAMERA_POOL: Array<{ camera: string; lenses: string[] }> = [
  { camera: "Canon EOS R5", lenses: ["RF 24-70mm F2.8 L IS USM", "RF 50mm F1.2 L USM"] },
  { camera: "Sony A7 IV", lenses: ["FE 24-105mm F4 G OSS", "FE 85mm F1.8"] },
  { camera: "Nikon Z6 II", lenses: ["NIKKOR Z 24-70mm f/4 S", "NIKKOR Z 50mm f/1.8 S"] },
  { camera: "Fujifilm X-T5", lenses: ["XF 16-55mm F2.8 R LM WR", "XF 35mm F1.4 R"] },
  { camera: "Panasonic Lumix S5 II", lenses: ["LUMIX S 20-60mm F3.5-5.6", "LUMIX S 50mm F1.8"] }
]

const APERTURE_POOL = [1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16]
const SHUTTER_POOL = [1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 8, 0.5]
const FOCAL_POOL = [16, 24, 35, 50, 85, 105, 135, 200]
const KEYWORD_POOL = [
  "Trip/Bali/Ubud",
  "Trip/Bali/Uluwatu",
  "Trip/Japan/Kyoto",
  "Trip/Japan/Tokyo",
  "Trip/Iceland/Highlands",
  "Work/Weddings",
  "Work/Portraits",
  "Work/Product",
  "Family/Holidays",
  "Nature/Wildlife"
]
/** Cumulative weights for ratings 0..5 — most demo photos are unrated. */
const RATING_WEIGHTS = [45, 25, 12, 9, 5, 4]

/**
 * A random element.
 * @param pool - The choices.
 * @returns One of them.
 */
const pick = <T>(pool: readonly T[]): T => pool[Math.floor(Math.random() * pool.length)]

/**
 * A random rating, weighted toward few stars.
 * @returns The rating.
 */
function pickRating(): Rating {
  const total = RATING_WEIGHTS.reduce((sum, w) => sum + w, 0)
  let roll = Math.random() * total
  for (let rating = 0; rating < RATING_WEIGHTS.length; rating++) {
    roll -= RATING_WEIGHTS[rating]
    if (roll < 0) return rating as Rating
  }
  return 0
}

/**
 * A random flag (10 % picks, 5 % rejects).
 * @returns The flag.
 */
function pickFlag(): Flag {
  const roll = Math.random()
  if (roll < 0.1) return "pick"
  if (roll < 0.15) return "reject"
  return "none"
}

/**
 * Zero to three random keywords.
 * @returns The keywords.
 */
function pickKeywords(): string[] {
  if (Math.random() < 0.5) return []
  const wanted = 1 + Math.floor(Math.random() * 3)
  const out = new Set<string>()
  while (out.size < wanted) out.add(pick(KEYWORD_POOL))
  return [...out]
}

/**
 * Log-uniform ISO in [100..12800], rounded to a plausible-looking value.
 * @returns The ISO value.
 */
function pickIso(): number {
  const iso = 100 * Math.pow(2, Math.random() * 7) // 2^7 = 128 → max 12800
  return Math.round(iso / 50) * 50
}

/**
 * A random 64-bit hash as hex.
 * @returns 16 hex characters.
 */
function randomPhash(): string {
  let hex = ""
  for (let i = 0; i < 16; i++) hex += Math.floor(Math.random() * 16).toString(16)
  return hex
}

/**
 * Plausible random EXIF for a demo photo.
 * @param captureDate - The capture time, ISO 8601.
 * @returns The EXIF data.
 */
function makeExif(captureDate: string): ExifData {
  const body = pick(CAMERA_POOL)
  return {
    camera: body.camera,
    lens: pick(body.lenses),
    iso: pickIso(),
    aperture: pick(APERTURE_POOL),
    shutter: pick(SHUTTER_POOL),
    focalLength: pick(FOCAL_POOL),
    dateTime: captureDate
  }
}

/**
 * A synthetic photo record.
 * @param sequence - Its number, used in the file name.
 * @param now - The current time in ms.
 * @returns The record.
 */
function makeRecord(sequence: number, now: number): ImageRecord {
  const captureDate = new Date(now - Math.random() * TWO_YEARS_MS).toISOString()
  const fileName = `DEMO_${String(sequence).padStart(6, "0")}.jpg`
  const processed = Math.random() < 0.25
  return {
    id: uuid(),
    fileName,
    relativePath: fileName,
    fileSize: Math.round(2_000_000 + Math.random() * 38_000_000),
    mimeType: "image/jpeg",
    dimensions: { width: 6000, height: 4000 },
    captureDate,
    importDate: new Date(now).toISOString(),
    exif: makeExif(captureDate),
    rating: pickRating(),
    colorLabel: Math.random() < 0.15 ? pick(COLOR_LABELS) : "none",
    flag: pickFlag(),
    keywords: pickKeywords(),
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: randomPhash(),
    isRaw: Math.random() < 0.2,
    unsupported: false,
    missing: false,
    processed,
    editedAt: processed ? new Date(now - Math.random() * TWO_YEARS_MS).toISOString() : undefined
  }
}

/**
 * One tiny JPEG per hue bucket — reused across all seeded records.
 * @returns One JPEG blob per hue.
 */
async function makeHueThumbnails(): Promise<Blob[]> {
  if (typeof OffscreenCanvas === "undefined") return []
  const blobs: Blob[] = []
  for (let i = 0; i < HUE_BUCKETS; i++) {
    const canvas = new OffscreenCanvas(THUMB_DIMENSION, THUMB_DIMENSION)
    const ctx = canvas.getContext("2d")
    if (!ctx) return []
    const hue = Math.round((i * 360) / HUE_BUCKETS)
    ctx.fillStyle = `hsl(${hue} 45% 42%)`
    ctx.fillRect(0, 0, THUMB_DIMENSION, THUMB_DIMENSION)
    ctx.fillStyle = `hsl(${hue} 55% 58%)`
    ctx.beginPath()
    ctx.moveTo(0, THUMB_DIMENSION)
    ctx.lineTo(THUMB_DIMENSION, 0)
    ctx.lineTo(THUMB_DIMENSION, THUMB_DIMENSION)
    ctx.closePath()
    ctx.fill()
    blobs.push(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.7 }))
  }
  return blobs
}

/**
 * Seeds `count` synthetic DEMO_* records into the open project in batches,
 * yielding to the event loop between batches so the UI stays responsive.
 * Requires an open project. `onProgress` receives the running record count.
 * @param count - How many records to add.
 * @param onProgress - Receives the running count.
 */
export async function seedDemoCatalog(count: number, onProgress?: (done: number) => void): Promise<void> {
  const state = useAppStore.getState()
  const projectId = state.catalog.projectId
  if (!projectId) throw new Error("No project open — open or create a project first.")

  const total = Math.max(0, Math.floor(count))
  if (total === 0) return

  // Continue numbering after any previously seeded demo records
  const startSequence = state.catalog.images.filter(img => img.fileName.startsWith("DEMO_")).length + 1

  // Per-image thumbnail writes are slow at scale: past the threshold only the
  // first THUMB_LIMIT records get (tiny, shared) thumbs; the grid shows
  // skeletons for the rest.
  const thumbBlobs = await makeHueThumbnails()
  const thumbLimit = total > THUMB_SKIP_THRESHOLD ? THUMB_LIMIT : total

  const now = Date.now()
  let done = 0

  while (done < total) {
    const batchSize = Math.min(BATCH_SIZE, total - done)
    const batch: ImageRecord[] = []

    for (let i = 0; i < batchSize; i++) {
      const index = done + i
      const record = makeRecord(startSequence + index, now)
      if (index < thumbLimit && thumbBlobs.length > 0) {
        const blob = thumbBlobs[index % thumbBlobs.length]
        // All three display sizes, so the compare view and large grid show demo
        // photos instead of permanent skeletons.
        await storage.writeAsset(projectId, "thumbnails", `${record.id}.jpg`, blob, "sm")
        await storage.writeAsset(projectId, "thumbnails", `${record.id}.jpg`, blob, "md")
        await storage.writeAsset(projectId, "thumbnails", `${record.id}.jpg`, blob, "lg")
      }
      batch.push(record)
    }

    useAppStore.getState().catalog.addImages(batch)
    done += batchSize
    onProgress?.(done)

    // Yield so rendering and autosave keep up between batches
    if (done < total) await new Promise(resolve => setTimeout(resolve))
  }
}
