// Model manifest (SRS-FTR-050): lists, per model, name, version, size, SHA-256 and licence/attribution. Run
// `bun run models:manifest` after replacing a `.onnx`: sizes and hashes are recomputed and the version is bumped
// automatically when a hash changed (that is the cache-busting key, see the runbook). `check:models` fails when a
// file and the manifest disagree.
//
// The manifest is source (`src/core/ai/model-manifest.data.json`), not a `public/` asset: the app embeds it at
// build time (`import … from "./model-manifest.data.json"`), and Vite warns (rightly) against importing JS/JSON out of
// `public/` — those files are meant to be fetched by URL, not bundled. The `.onnx` files sit beside it in
// `src/core/ai/models/`; the build emits each as a hashed asset that core/ai fetches on demand.
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"

export const DIR = "src/core/ai/models"
export const MANIFEST = "src/core/ai/model-manifest.data.json"

/** One model's licence facts. */
export interface ModelInfo {
  name: string
  purpose: string
  licence: string
  attribution: string
  credit?: string
  source: string
}

/** A manifest entry: the licence facts plus what the file on disk says. */
export interface ManifestEntry extends Omit<ModelInfo, "name" | "credit"> {
  file: string
  version: number
  size: number
  sha256: string
  credit?: string
}

/** The manifest file. */
export interface Manifest {
  schema?: number
  models: Record<string, ManifestEntry>
}

/** Licence facts are people's decisions, not derivable from bytes — they live here. */
export const MODELS: ModelInfo[] = [
  {
    name: "superres-x4",
    purpose: "AI Super-Resolution",
    licence: "BSD-3-Clause",
    attribution: "Real-ESRGAN realesr-general-x4v3 (xinntao); ONNX export MIT",
    source: "https://github.com/xinntao/Real-ESRGAN"
  },
  {
    name: "denoise",
    purpose: "AI Denoise",
    licence: "CC-BY-4.0",
    attribution: "1xDeNoise_realplksr_otf by Philip Hofmann (Phhofm), used unmodified",
    credit: "Philip Hofmann",
    source: "https://github.com/Phhofm/models/releases/tag/1xDeNoise_realplksr_otf"
  },
  {
    name: "picodet-s",
    purpose: "Person detection (Select Subject)",
    licence: "Apache-2.0",
    attribution: "PP-PicoDet-S (PaddleDetection), unmodified",
    source: "https://github.com/PaddlePaddle/PaddleDetection"
  },
  {
    name: "u2netp",
    purpose: "Salient-object segmentation (Select Subject)",
    licence: "Apache-2.0",
    attribution: "U²-Net small (Qin et al.); ONNX export by rembg (MIT)",
    source: "https://github.com/xuebinqin/U-2-Net"
  },
  {
    name: "auto-enhance-cnn",
    purpose: "Auto-Enhance scene analysis",
    licence: "in-house",
    attribution: "Trained in-house on MIT-Adobe FiveK; original weights",
    source: "training/auto-enhance-cnn"
  }
]

/**
 * Hex SHA-256 of a file's bytes.
 * @param bytes - The file contents.
 * @returns The lowercase hex digest.
 */
export const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex")

/**
 * The manifest as it should be, given the files on disk and the previous manifest (for version bumps).
 * @param previous - The manifest currently on disk.
 * @param read - Reads a model file (injectable for tests).
 * @returns The manifest object to write.
 */
export function buildManifest(
  previous: Manifest | undefined,
  read: (file: string) => Uint8Array = f => readFileSync(f)
): Manifest {
  const models: Record<string, ManifestEntry> = {}
  for (const m of MODELS) {
    const bytes = read(`${DIR}/${m.name}.onnx`)
    const hash = sha256(bytes)
    const before = previous?.models?.[m.name]
    let version = 1
    if (before) version = before.sha256 === hash ? before.version : before.version + 1
    models[m.name] = {
      file: `${m.name}.onnx`,
      version,
      size: bytes.length,
      sha256: hash,
      purpose: m.purpose,
      licence: m.licence,
      attribution: m.attribution,
      ...(m.credit ? { credit: m.credit } : {}),
      source: m.source
    }
  }
  return { schema: 1, models }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const previous: Manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : { models: {} }
  const next = buildManifest(previous)
  writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + "\n")
  for (const [name, m] of Object.entries(next.models))
    console.log(`${name}: v${m.version}, ${m.size} B, ${m.sha256.slice(0, 12)}…`)
}
