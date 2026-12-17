import { describe, it, expect } from "bun:test"
import { readPixelsAsync } from "../../../helpers/gl-readback.helpers"
import type { ReadbackGL } from "../../../types/gl-readback.types"

/** A fake GL whose fence signals after `signalAfter` polls. Records the call order. */
function fakeGL(signalAfter: number) {
  const calls: string[] = []
  let polls = 0
  const gl = {
    FRAMEBUFFER: 0,
    PIXEL_PACK_BUFFER: 1,
    STREAM_READ: 2,
    RGBA: 3,
    UNSIGNED_BYTE: 4,
    SYNC_GPU_COMMANDS_COMPLETE: 5,
    ALREADY_SIGNALED: 6,
    CONDITION_SATISFIED: 7,
    createBuffer: () => ({}) as WebGLBuffer,
    deleteBuffer: () => calls.push("deleteBuffer"),
    bindBuffer: () => calls.push("bindBuffer"),
    bindFramebuffer: (_t: number, f: unknown) => calls.push(f ? "bindFbo" : "unbindFbo"),
    bufferData: () => calls.push("bufferData"),
    readPixels: () => calls.push("readPixels"),
    fenceSync: () => ({}) as WebGLSync,
    clientWaitSync: () => (++polls > signalAfter ? 6 : 8),
    deleteSync: () => calls.push("deleteSync"),
    getBufferSubData: (_t: number, _o: number, dst: ArrayBufferView) => {
      calls.push("getBufferSubData")
      new Uint8Array(dst.buffer).fill(9)
    },
    flush: () => calls.push("flush"),
    isContextLost: () => false
  } satisfies ReadbackGL
  return { gl, calls, polls: () => polls }
}

describe("readPixelsAsync", () => {
  it("queues the read, waits on the fence without blocking, then returns the pixels and frees GL objects", async () => {
    const { gl, calls, polls } = fakeGL(3)
    const pixels = await readPixelsAsync(gl, 2, 2, {} as WebGLFramebuffer, { pollMs: 1 })
    expect(pixels).toEqual(new Uint8ClampedArray(16).fill(9))
    expect(polls()).toBe(4)
    // the read is queued from the given framebuffer, which is unbound again before anything waits
    expect(calls.indexOf("bindFbo")).toBeLessThan(calls.indexOf("readPixels"))
    expect(calls.indexOf("readPixels")).toBeLessThan(calls.indexOf("unbindFbo"))
    expect(calls.indexOf("unbindFbo")).toBeLessThan(calls.indexOf("getBufferSubData"))
    expect(calls.slice(-2)).toEqual(["deleteSync", "deleteBuffer"])
  })

  it("yields to the event loop while the fence is pending", async () => {
    const { gl } = fakeGL(2)
    let ticked = false
    setTimeout(() => (ticked = true), 0)
    await readPixelsAsync(gl, 1, 1, null, { pollMs: 5 })
    expect(ticked).toBe(true)
  })

  it("resolves null when the fence never signals in time, or the context dies", async () => {
    expect(await readPixelsAsync(fakeGL(1e9).gl, 1, 1, null, { pollMs: 1, timeoutMs: 15 })).toBeNull()
    let dead = false
    const { gl } = fakeGL(1e9)
    const p = readPixelsAsync(gl, 1, 1, null, { pollMs: 1, isDead: () => dead })
    dead = true
    expect(await p).toBeNull()
  })
})

describe("readPixelsAsync without GL objects", () => {
  it("resolves null without reading when no buffer can be made", async () => {
    const { gl, calls } = fakeGL(0)
    expect(await readPixelsAsync({ ...gl, createBuffer: () => null as never }, 1, 1, null)).toBeNull()
    expect(calls).toEqual([])
  })

  it("frees the buffer and resolves null when no fence can be made", async () => {
    const { gl, calls } = fakeGL(0)
    expect(await readPixelsAsync({ ...gl, fenceSync: () => null }, 1, 1, null)).toBeNull()
    expect(calls.at(-1)).toBe("deleteBuffer")
    expect(calls).not.toContain("getBufferSubData")
  })
})
