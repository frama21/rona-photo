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
