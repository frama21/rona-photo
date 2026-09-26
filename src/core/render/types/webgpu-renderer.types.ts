export interface GpuTarget {
  texture: GPUTexture
  view: GPUTextureView
  width: number
  height: number
  format: GPUTextureFormat
}
