export const BATCH_SIZE = 500

/** Above this count, only the first THUMB_LIMIT records get thumbnails. */
export const THUMB_SKIP_THRESHOLD = 2000

export const THUMB_LIMIT = 200

export const HUE_BUCKETS = 8

export const THUMB_DIMENSION = 64

export const TWO_YEARS_MS = 2 * 365 * 24 * 60 * 60 * 1000

export const CAMERA_POOL: Array<{ camera: string; lenses: string[] }> = [
  { camera: "Canon EOS R5", lenses: ["RF 24-70mm F2.8 L IS USM", "RF 50mm F1.2 L USM"] },
  { camera: "Sony A7 IV", lenses: ["FE 24-105mm F4 G OSS", "FE 85mm F1.8"] },
  { camera: "Nikon Z6 II", lenses: ["NIKKOR Z 24-70mm f/4 S", "NIKKOR Z 50mm f/1.8 S"] },
  { camera: "Fujifilm X-T5", lenses: ["XF 16-55mm F2.8 R LM WR", "XF 35mm F1.4 R"] },
  { camera: "Panasonic Lumix S5 II", lenses: ["LUMIX S 20-60mm F3.5-5.6", "LUMIX S 50mm F1.8"] }
]

export const APERTURE_POOL = [1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16]

export const SHUTTER_POOL = [1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 8, 0.5]

export const FOCAL_POOL = [16, 24, 35, 50, 85, 105, 135, 200]

export const KEYWORD_POOL = [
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
export const RATING_WEIGHTS = [45, 25, 12, 9, 5, 4]
