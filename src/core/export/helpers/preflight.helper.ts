import {
  ENCODER_FIXED_BYTES,
  FLOAT_TARGET_BPP,
  JPEG_MCU_ROWS,
  LIVE_FLOAT_TARGETS,
  MIN_BAND,
  MIN_TILE,
  SOURCE_TILE
} from "@/core/export/constants/export-profile.constant"
import type {
  ExportProfile,
  MemoryEstimate,
  PreflightInput,
  PreflightResult
} from "@/core/export/types/export-profile.types"

/**
 * Estimates the live bytes of the render phase for one tile size and band height: the pass graph's float targets and
 * the source atlas for one tile (with halo), the source cache blocks it touches, the tile readback, the band buffer
 * and the encoder. Deliberately pessimistic (every target alive at once).
 * @param input - Output/source size, formats and halo.
 * @param tileSize - Output tile edge.
 * @param bandHeight - Output rows per band.
 * @returns The estimate by owner.
 */
export function estimateExportMemory(input: PreflightInput, tileSize: number, bandHeight: number): MemoryEstimate {
  const padded = tileSize + 2 * input.haloPx
  const targets = padded * padded * FLOAT_TARGET_BPP * LIVE_FLOAT_TARGETS
  const halfBlur = 2 * Math.ceil(padded / 2) ** 2 * 4
  // Source footprint of one padded output tile, plus a block on each side for resampling and rotation.
  const srcEdge = Math.ceil(padded * Math.max(1, input.sourceScale))
  const blocks = (Math.ceil(srcEdge / SOURCE_TILE) + 1) ** 2
  const sourceAtlas = srcEdge * srcEdge * input.sourceBytesPerPixel
  const sourceTiles = blocks * SOURCE_TILE * SOURCE_TILE * input.sourceBytesPerPixel + sourceAtlas
  const gpuTargets = targets + halfBlur
  const outBpp = input.bitDepth === 16 ? 8 : 4
  const tileReadback = tileSize * tileSize * outBpp
  const band = input.outputWidth * bandHeight * outBpp
  const encoder = ENCODER_FIXED_BYTES + input.outputWidth * JPEG_MCU_ROWS * 4
  return {
    gpuTargets,
    sourceTiles,
    tileReadback,
    band,
    encoder,
    total: gpuTargets + sourceTiles + tileReadback + band + encoder
  }
}

/**
 * Bytes the export needs on disk: the source tile cache plus the (uncompressed-bound) output file.
 * @param input - Output/source size and formats.
 * @returns The storage estimate.
 */
export function estimateExportStorage(input: PreflightInput): number {
  const cols = Math.ceil(input.sourceWidth / SOURCE_TILE)
  const rows = Math.ceil(input.sourceHeight / SOURCE_TILE)
  const cache = cols * rows * SOURCE_TILE * SOURCE_TILE * input.sourceBytesPerPixel
  const output = input.outputWidth * input.outputHeight * (input.bitDepth === 16 ? 6 : 3)
  return cache + output
}

/**
 * Checks one photo against the profile before any work: halves the band height, then the tile size, down to their
 * floors until the estimate fits the budget; fails with a reason when it still does not (or storage is short).
 * @param input - The photo's sizes and formats.
 * @param profile - The device profile.
 * @returns The parameters to use, or the reason it cannot run.
 */
export function preflightExport(input: PreflightInput, profile: ExportProfile): PreflightResult {
  const storageBytes = estimateExportStorage(input)
  let tileSize = profile.tileSize
  let bandHeight = profile.bandHeight
  let estimate = estimateExportMemory(input, tileSize, bandHeight)

  if (tileSize + 2 * input.haloPx > profile.maxTextureSize)
    return { ok: false, reason: "texture", estimate, storageBytes }

  while (estimate.total > profile.memoryBudgetBytes) {
    if (bandHeight > MIN_BAND) bandHeight = Math.max(MIN_BAND, bandHeight / 2)
    else if (tileSize > MIN_TILE) tileSize = Math.max(MIN_TILE, tileSize / 2)
    else return { ok: false, reason: "memory", estimate, storageBytes }
    estimate = estimateExportMemory(input, tileSize, bandHeight)
  }

  if (input.availableStorageBytes !== undefined && storageBytes > input.availableStorageBytes)
    return { ok: false, reason: "storage", estimate, storageBytes }
  return { ok: true, tileSize, bandHeight, estimate, storageBytes }
}
