/**
 * Deterministic v1.3.0 compatibility corpus (SRS-DAT-001). No randomness, no clock:
 * the same call always returns the same bytes, so snapshots stay stable.
 * Built with the FROZEN defaults so the corpus itself cannot drift with the live code.
 */
import { createDefaultEditSettings } from "./frozen"

type Json = Record<string, unknown>

const pad = (n: number, w = 4) => String(n).padStart(w, "0")
const uid = (kind: string, n: number) => `00000000-${kind}-4000-8000-${pad(n, 12)}`
const DAY = (n: number) => new Date(Date.UTC(2026, 0, 1 + (n % 300))).toISOString()

/** One image record as v1.3.0 wrote it. `edited` images carry real adjustments and history. */
export function makeImage(n: number, opts: { edited?: boolean } = {}): Json {
  const base = createDefaultEditSettings()
  const editSettings = opts.edited ? { ...base, exposure: 0.35, contrast: 12, highlights: -20, temp: 5600 } : base
  return {
    id: uid("0000", n),
    fileName: `IMG_${pad(n)}.${n % 3 === 0 ? "ARW" : "jpg"}`,
    relativePath: `shoot-${pad(Math.floor(n / 100), 2)}/IMG_${pad(n)}.${n % 3 === 0 ? "ARW" : "jpg"}`,
    fileSize: 4_000_000 + n,
    mimeType: n % 3 === 0 ? "image/x-sony-arw" : "image/jpeg",
    dimensions: { width: 6000, height: 4000 },
    captureDate: DAY(n),
    importDate: DAY(n + 1),
    exif: {
      camera: "ILCE-7M4",
      lens: "FE 35mm F1.8",
      iso: 100 + (n % 8) * 100,
      aperture: 2.8,
      shutter: 1 / 250,
      focalLength: 35
    },
    rating: n % 6,
    colorLabel: ["none", "red", "yellow", "green", "blue", "purple"][n % 6],
    flag: ["none", "pick", "reject"][n % 3],
    keywords: n % 2 ? ["travel", "travel/indonesia"] : [],
    metadata: n % 5 === 0 ? { title: `Shot ${n}`, copyright: "© Test", location: { lat: -6.2, lng: 106.8 } } : {},
    editSettings,
    masks: [],
    snapshots: [],
    history: opts.edited
      ? [{ id: uid("0001", n), label: "Exposure", at: DAY(n + 2), settings: editSettings, masks: [] }]
      : [],
    historyIndex: opts.edited ? 0 : -1,
    phash: pad(n, 16),
    isRaw: n % 3 === 0,
    unsupported: false,
    missing: false,
    processed: !!opts.edited
  }
}

/** Distinct project id per size, for tests that share module-level storage caches. */
export const uidFor = (n: number) => uid("0009", n)

export const SETTINGS = { mode: "directory", previewResolution: 1920, writeSidecars: true }

export const PRESETS = [
  {
    id: uid("0002", 1),
    name: "Warm Portrait",
    folder: "Portrait",
    category: "user",
    createdAt: DAY(1),
    panels: ["light", "color"],
    settings: { exposure: 0.3, temp: 6200 }
  },
  {
    id: uid("0002", 2),
    name: "Punchy",
    folder: "General",
    category: "favorites",
    createdAt: DAY(2),
    panels: ["light"],
    settings: { contrast: 25 }
  }
]

export const EXPORT_PRESETS = [
  {
    id: uid("0003", 1),
    name: "Web 2048",
    settings: {
      format: "jpeg",
      quality: 85,
      colorSpace: "srgb",
      resizeMode: "long-edge",
      resizeValue: 2048,
      ppi: 72,
      sharpenFor: "screen",
      metadata: "copyright",
      namingTemplate: "{OriginalName}-web",
      watermark: { enabled: false, text: "", position: "bottom-right", opacity: 60, scale: 20 }
    }
  },
  {
    // saved by a build before bitDepth/watermark.kind existed
    id: uid("0003", 2),
    name: "Legacy TIFF",
    settings: {
      format: "tiff",
      quality: 90,
      colorSpace: "adobe-rgb",
      resizeMode: "original",
      resizeValue: 0,
      ppi: 300,
      sharpenFor: "none",
      metadata: "all",
      namingTemplate: "{OriginalName}",
      watermark: { enabled: false, text: "", position: "center", opacity: 50, scale: 10 }
    }
  }
]

/** A ProjectDB with `count` images (every 10th edited). */
export function makeDb(count: number, mode: "directory" | "opfs" = "directory"): Json {
  return {
    version: "1.0.0",
    id: uid("0004", 1),
    name: `Corpus ${count}`,
    createdAt: DAY(0),
    updatedAt: DAY(3),
    settings: { ...SETTINGS, mode, writeSidecars: mode === "directory" },
    images: Array.from({ length: count }, (_, i) => makeImage(i, { edited: i % 10 === 0 })),
    collections: [
      { id: uid("0005", 1), name: "Best", imageIds: [uid("0000", 0), uid("0000", 10)], createdAt: DAY(1) }
    ],
    smartCollections: [
      { id: uid("0006", 1), name: "5 stars", match: "all", rules: [{ field: "rating", op: "gte", value: 5 }] }
    ],
    presets: PRESETS,
    exportPresets: EXPORT_PRESETS,
    keywordSets: [{ id: uid("0007", 1), name: "Travel", keywords: ["travel", "travel/indonesia"] }],
    thumbSigs: { [uid("0000", 0)]: "sig-a" }
  }
}

/** DB from an older build: images lack newer settings fields, carry unknown ones, and one holds NaN-like junk. */
export function makeLegacyDb(): Json {
  const db = makeDb(3)
  const images = db.images as Json[]
  images[0].editSettings = { exposure: 1.2, contrast: "7", removedLongAgo: 42 }
  images[1].editSettings = { exposure: "NaN", highlights: null }
  delete db.keywordSets
  delete db.thumbSigs
  return db
}

/** Sidecars as a user might have next to an original. */
export const RONA_SIDECAR = JSON.stringify({
  editSettings: { exposure: -0.5, contrast: 15 },
  masks: [
    { kind: "linear", x1: 0.1, y1: 0.2, x2: 0.9, y2: 0.8, adjustments: { exposure: 0.4 } },
    { kind: "bogus" }
  ],
  rating: 4
})

export const XMP_SIDECAR = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
 xmp:Rating="3" xmp:Label="Blue" crs:Exposure2012="+0.50" crs:Contrast2012="+10" crs:Temperature="5500" crs:Tint="+4" crs:Vibrance="+20" crs:ToneCurvePV2012Red="0, 0">
</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`

/** localStorage as v1.3.0 wrote it (zustand persist, no `version`). Includes the retired "system" theme. */
export const LOCAL_STORAGE = {
  current: {
    state: {
      ui: {
        theme: "light",
        accentColor: "amber",
        density: "compact",
        gpuBackend: "webgl2",
        defaultExportQuality: 90,
        cropGuide: "golden",
        notifyOnExport: true,
        sidebarOpen: false,
        panelOpen: true,
        filmstripVisible: false,
        openPanels: ["light", "color"],
        shortcutOverrides: { "rating-1": "1" }
      },
      catalog: { gridThumbSize: "lg" }
    }
  },
  retiredSystemTheme: { state: { ui: { theme: "system", accentColor: "violet" } } },
  unknownAccent: { state: { ui: { accentColor: "chartreuse" } } }
}
