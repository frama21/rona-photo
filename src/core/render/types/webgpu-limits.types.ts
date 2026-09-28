/** Limits read from a GPU adapter that export and preview ask the device for. */
export type AdapterLimits = Pick<
  GPUSupportedLimits,
  "maxBufferSize" | "maxStorageBufferBindingSize" | "maxTextureDimension2D"
>
