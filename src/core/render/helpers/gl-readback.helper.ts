import type { ReadbackGL, ReadbackOptions } from "@/core/render/types/gl-readback.types"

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
