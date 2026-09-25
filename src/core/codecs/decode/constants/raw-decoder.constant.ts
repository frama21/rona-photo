/** Import only reads the embedded preview or a half-size demosaic; a full demosaic on a phone is slower. */
export const IMPORT_TIMEOUT_MS = 45_000

export const FULL_TIMEOUT_MS = 120_000

/**
 * LibRaw settings of the PV2 decode (ADR-0022): camera RGB (`outputColor` 0, the matrix is applied on the GPU),
 * as-shot white balance, 16 bits and no auto-brightening. libraw-wasm ignores `gamm`, so LibRaw's BT.709 curve is
 * still applied and undone in `buildLibRawLinearLut`.
 */
export const LINEAR_DECODE_SETTINGS = {
  useCameraWb: true,
  outputColor: 0,
  outputBps: 16,
  noAutoBright: true
} as const
