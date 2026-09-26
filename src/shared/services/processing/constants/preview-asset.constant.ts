/**
 * Marks previews rendered from a RAW demosaic (vs. the embedded JPEG). "-pv2" since RAW Process Version 2
 * (ADR-0022): the older "-demosaic" previews came from the 8-bit display-referred decode and are left unread, so
 * every RAW re-renders once through the new pipeline.
 */
export const DEMOSAIC_PREVIEW_SUFFIX = "-pv2"

/** File-name suffix of a RAW's cached PV2 linear preview (half floats, see `encodeLinearCache`). */
export const LINEAR_PREVIEW_SUFFIX = "-pv2.lin"
