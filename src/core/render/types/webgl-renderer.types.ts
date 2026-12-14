export interface Target {
  texture: WebGLTexture
  fbo: WebGLFramebuffer
  width: number
  height: number
}

/** Storage of a render target: RGBA or single-channel, half-float or 8-bit. */
export type GlTargetFormat = "rgba16f" | "rgba8" | "r16f" | "r8"
