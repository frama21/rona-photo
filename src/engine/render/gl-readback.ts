/**
 * Non-blocking pixel readback for WebGL2. `gl.readPixels` into an ArrayBuffer stalls the calling thread until the GPU
 * has finished everything queued before it — on the main thread that is a whole frame (≈ 490 ms with software GL, the
 * long task seen after the first render of a RAW; on a real GPU a shorter stall, still a hitch). Reading into a pixel
 * pack buffer and polling a fence lets the frame finish on the GPU while the page keeps running (SRS-ENG-009/010).
 */

/** The subset of WebGL2 used here (keeps the helper testable without a GL context). */
export interface ReadbackGL {
  FRAMEBUFFER: number
  PIXEL_PACK_BUFFER: number
  STREAM_READ: number
  RGBA: number
  UNSIGNED_BYTE: number
  SYNC_GPU_COMMANDS_COMPLETE: number
  ALREADY_SIGNALED: number
  CONDITION_SATISFIED: number
  createBuffer(): WebGLBuffer | null
  deleteBuffer(b: WebGLBuffer | null): void
  bindBuffer(target: number, b: WebGLBuffer | null): void
  bindFramebuffer(target: number, f: WebGLFramebuffer | null): void
  bufferData(target: number, size: number, usage: number): void
  readPixels(x: number, y: number, w: number, h: number, format: number, type: number, offset: number): void
  fenceSync(condition: number, flags: number): WebGLSync | null
  clientWaitSync(sync: WebGLSync, flags: number, timeout: number): number
  deleteSync(sync: WebGLSync | null): void
  getBufferSubData(target: number, srcByteOffset: number, dst: ArrayBufferView): void
  flush(): void
  isContextLost(): boolean
}

export interface ReadbackOptions {
  /** Delay between fence polls, ms. */
  pollMs?: number
  /** Give up (resolve null) after this long. */
  timeoutMs?: number
  /** True when the owner was disposed — checked after every wait (a lost context is detected by the helper). */
  isDead?: () => boolean
}

/**
 * Reads the RGBA8 pixels of `framebuffer` without blocking (the default framebuffer is rebound right after the read is queued). Resolves null when the
 * fence never signals in time or the context died meanwhile; the caller decides whether to fall back.
 * @param gl - The WebGL2 context.
 * @param width - Read width in pixels.
 * @param height - Read height in pixels.
 * @param framebuffer - The framebuffer to read.
 * @returns The pixels, or null.
 */
export async function readPixelsAsync(
  gl: ReadbackGL,
  width: number,
  height: number,
  framebuffer: WebGLFramebuffer | null,
  { pollMs = 4, timeoutMs = 2000, isDead = () => false }: ReadbackOptions = {}
): Promise<Uint8ClampedArray | null> {
  const buffer = gl.createBuffer()
  if (!buffer) return null
  const size = width * height * 4
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
  gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ)
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0) // queued: the data is captured at this point
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null) // restored before any waiting, so later passes are unaffected
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  gl.flush()
  if (!sync) {
    gl.deleteBuffer(buffer)
    return null
  }
  try {
    const deadline = Date.now() + timeoutMs
    for (;;) {
      if (isDead() || gl.isContextLost()) return null
      const status = gl.clientWaitSync(sync, 0, 0)
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) break
      if (Date.now() > deadline) return null
      await new Promise(resolve => setTimeout(resolve, pollMs))
    }
    if (isDead() || gl.isContextLost()) return null
    const pixels = new Uint8ClampedArray(size)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    return pixels
  } finally {
    if (!isDead() && !gl.isContextLost()) {
      gl.deleteSync(sync)
      gl.deleteBuffer(buffer)
    }
  }
}
