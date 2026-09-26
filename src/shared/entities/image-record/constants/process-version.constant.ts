/** RAW Process Version of the linear, scene-referred pipeline (ADR-0022). Absent on a record = display-referred. */
export const RAW_PROCESS_VERSION = 2

/** Accepted range of a stored as-shot temperature, in kelvin. */
export const AS_SHOT_KELVIN_RANGE: readonly [number, number] = [1000, 50000]

/** Accepted range of a stored as-shot tint. */
export const AS_SHOT_TINT_RANGE: readonly [number, number] = [-150, 150]
