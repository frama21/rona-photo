/** Where a cached linear image came from, and the sensor size when known (see {@link encodeLinearCache}). */
export interface LinearCacheMeta {
  source: "ahd" | "half"
  fullW?: number
  fullH?: number
}
