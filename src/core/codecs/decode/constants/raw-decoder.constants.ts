/** Import only reads the embedded preview or a half-size demosaic; a full demosaic on a phone is slower. */
export const IMPORT_TIMEOUT_MS = 45_000

export const FULL_TIMEOUT_MS = 120_000

/** How long a file opened for the half-size decode stays open for the full decode that follows it. */
export const PARKED_RAW_MS = 10_000

/**
 * LibRaw settings of the PV2 decode (ADR-0022): camera RGB (`outputColor` 0, the matrix is applied on the GPU),
 * as-shot white balance, 16 bits and no auto-brightening. RONA's own LibRaw build does honour `gamm` (a linear
 * output would be valid), but it is not used: LibRaw's BT.709 curve is still applied and the LUT in
 * `buildLibRawLinearLut` undoes it, on purpose.
 */
export const LINEAR_DECODE_SETTINGS = {
  useCameraWb: true,
  outputColor: 0,
  outputBps: 16,
  noAutoBright: true
} as const
