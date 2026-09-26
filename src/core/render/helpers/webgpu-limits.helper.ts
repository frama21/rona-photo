import type { AdapterLimits } from "@/core/render/types/webgpu-limits.types"

/**
 * Builds `requiredLimits` for `adapter.requestDevice()` from what the adapter supports,
 * instead of the spec defaults (256 MB buffers, 8192 px textures). Missing values are left
 * out so the device falls back to its default for them.
 * @param limits - The adapter's supported limits.
 * @returns The limits to request.
 */
export function webgpuRequiredLimits(limits: Partial<AdapterLimits>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const key of ["maxBufferSize", "maxStorageBufferBindingSize", "maxTextureDimension2D"] as const) {
    const v = limits[key]
    if (typeof v === "number" && v > 0) out[key] = v
  }
  return out
}
