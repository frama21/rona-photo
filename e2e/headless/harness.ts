/**
 * The engine without the app (ADR-0058): open a photo, apply a preset, undo it, export. Only the core's doors, its data
 * model and its general parts are imported; `headless.spec.ts` checks that, and that nothing else is loaded.
 */
import { applyEdit, jumpTo } from "@/core/edit"
import { createRenderer, grainSeedFor, readLutForSettings, renderRecordToCanvas } from "@/core/render"
import { disposeExportWorker, exportPhotoInWorker, openExportSite, runExportBatch } from "@/core/export"
import { importPhoto } from "@/core/project"
import { applyPartialSettings } from "@/core/entities/edit-settings"
import { BUILT_IN_PRESETS, type ExportSettings } from "@/core/entities/preset"
import { decodeImageFile } from "@/core/codecs/decode/services"
import { storage } from "@/core/storage/services"

const PROJECT = "headless"

const EXPORT: ExportSettings = {
  format: "jpeg",
  quality: 92,
  colorSpace: "srgb",
  resizeMode: "original",
  resizeValue: 2048,
  ppi: 240,
  sharpenFor: "none",
  metadata: "all",
  includeLocation: false,
  watermark: { enabled: false, text: "", position: "bottom-right", opacity: 50, scale: 3 },
  namingTemplate: "{OriginalName}"
}

/** A 600x400 colour gradient with a few flat patches, as a JPEG file. */
async function makePhoto(): Promise<File> {
  const canvas = new OffscreenCanvas(600, 400)
  const ctx = canvas.getContext("2d")!
  const gradient = ctx.createLinearGradient(0, 0, 600, 400)
  gradient.addColorStop(0, "#123")
  gradient.addColorStop(0.5, "#587")
  gradient.addColorStop(1, "#ec9")
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 600, 400)
  for (const [i, color] of ["#c33", "#3a5", "#36c", "#eb3"].entries()) {
    ctx.fillStyle = color
    ctx.fillRect(40 + i * 140, 150, 100, 100)
  }
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 })
  return new File([blob], "headless.jpg", { type: "image/jpeg" })
}

/** The RGBA pixels of a bitmap, which is closed. */
function pixelsOf(bitmap: ImageBitmap): Uint8ClampedArray {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data
}

/** How many channel values differ, and their mean absolute difference (0..255). */
function compare(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  if (a.length !== b.length) throw new Error(`size differs: ${a.length} vs ${b.length}`)
  let changed = 0
  let sum = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) changed++
    sum += Math.abs(a[i] - b[i])
  }
  return { changed, mean: sum / a.length }
}

const stamp = () => ({ id: crypto.randomUUID(), at: new Date().toISOString() })

async function run() {
  // Open: the file becomes a photo of a project, then its stored original is decoded.
  const file = await makePhoto()
  const record = await importPhoto(
    { file, relativePath: file.name },
    {
      projectId: PROJECT,
      copyOriginal: true,
      previewResolution: 2048,
      sizes: [{ name: "preview", maxDimension: 2048 }],
      rules: { maxRonaBytes: 0, maxXmpBytes: 0, isShallow: () => true, newId: () => crypto.randomUUID() }
    }
  )
  const original = await storage.readAsset(PROJECT, "originals", record.relativePath)
  if (!original) throw new Error("original not stored")
  const { bitmap } = await decodeImageFile(
    new File([original], record.fileName, { type: record.mimeType }),
    "full"
  )

  const canvas = new OffscreenCanvas(1, 1)
  const renderer = await createRenderer(canvas, "webgl2")
  if (!renderer?.isAvailable) throw new Error("no WebGL2 renderer")
  const render = async () => {
    await renderRecordToCanvas(renderer, canvas, bitmap, record)
    const snap = await renderer.snapshot()
    if (!snap) throw new Error("snapshot failed")
    return pixelsOf(snap)
  }

  // An edit before the preset, so that undo has to bring back this state and not just the defaults.
  const editSettings = applyPartialSettings(record.editSettings, { exposure: 0.3 })
  Object.assign(record, applyEdit(record, { editSettings }, "Exposure", stamp()))
  const before = await render()

  const preset = BUILT_IN_PRESETS.find(p => p.id === "builtin-bw-punch")
  if (!preset) throw new Error("preset missing")
  const withPreset = applyPartialSettings(record.editSettings, preset.settings)
  Object.assign(
    record,
    applyEdit(record, { editSettings: withPreset }, `Applied Preset "${preset.name}"`, stamp())
  )
  const presetPixels = await render()

  const undo = jumpTo(record, record.historyIndex - 1, new Date().toISOString())
  if (!undo) throw new Error("nothing to undo")
  Object.assign(record, undo)
  const undone = await render()
  const backend = renderer.backend
  renderer.dispose()
  bitmap.close()

  // Export through the real batch and worker.
  const files: Array<{ blob: Blob; path: string }> = []
  const result = { exported: 0, cancelled: false, written: [] }
  await runExportBatch(
    {
      jobId: crypto.randomUUID(),
      projectId: PROJECT,
      settings: EXPORT,
      gpuBackend: "webgl2",
      hints: {},
      sources: {
        original: image => storage.readAsset(PROJECT, "originals", image.relativePath),
        maskBitmap: async () => null,
        lut: settings => readLutForSettings(settings, PROJECT),
        watermark: async () => null,
        grainSeed: grainSeedFor
      },
      images: [record],
      site: await openExportSite({ kind: "downloads" }, null, [record]),
      signal: new AbortController().signal,
      result
    },
    {
      exportPhoto: exportPhotoInWorker,
      dispose: disposeExportWorker,
      prepare: async image => ({ image, missing: false }),
      trace: () => ({ record: () => undefined, finish: () => undefined }),
      progress: () => undefined,
      done: () => undefined,
      advance: () => undefined,
      deliver: async (blob, path) => void files.push({ blob, path }),
      failed: async (_image, error) => {
        throw error
      }
    }
  )
  const out = files[0]
  if (!out) throw new Error("nothing exported")
  const head = new Uint8Array(await out.blob.slice(0, 3).arrayBuffer())
  const tail = new Uint8Array(await out.blob.slice(-2).arrayBuffer())
  const decoded = await createImageBitmap(out.blob)
  const size = { width: decoded.width, height: decoded.height }
  const exportedPixels = pixelsOf(decoded)

  return {
    opened: { ...record.dimensions, backend },
    presetChanged: compare(before, presetPixels).changed,
    undoChanged: compare(before, undone).changed,
    exported: {
      count: result.exported,
      path: out.path,
      type: out.blob.type,
      markers: [...head, ...tail],
      ...size,
      meanFromUndone: compare(exportedPixels, undone).mean,
      meanFromPreset: compare(exportedPixels, presetPixels).mean
    }
  }
}

declare global {
  interface Window {
    headless: { run: typeof run }
  }
}
window.headless = { run }
document.title = "ready"
