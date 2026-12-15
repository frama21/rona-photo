/** Times the Develop canvas from inside the page: input → the frame that answers it, finished by the GPU. */
import { expect, type Page } from "@playwright/test"

interface Frame {
  /** When the GPU finished the frame. */
  done: number
  /** The oldest input not yet shown when the frame was drawn (0: none). */
  input: number
  /** The frame is the first one of another photo (its source was just uploaded). */
  upload: boolean
}
export type Probe = {
  __p: {
    input: number
    upload: boolean
    frames: Frame[]
    long: { at: number; ms: number }[]
    backend: string
    /** Last touch or click, to map page coordinates to screen ones. */
    at: { x: number; y: number }
  }
}

/**
 * Installs the probe: it wraps the WebGL2 and WebGPU calls that upload a photo and draw a frame, only for the canvas of
 * the image viewer, and waits for the GPU with a fence.
 * @param page - The page, before its first navigation.
 */
export async function installProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const p: Probe["__p"] = { input: 0, upload: false, frames: [], long: [], backend: "", at: { x: 0, y: 0 } }
    ;(window as never as Probe).__p = p
    for (const type of ["pointermove", "click", "keydown"])
      window.addEventListener(type, e => (p.input ||= e.timeStamp), { capture: true })
    window.addEventListener("pointerdown", e => (p.at = { x: e.clientX, y: e.clientY }), { capture: true })
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) p.long.push({ at: e.startTime, ms: e.duration })
    }).observe({ type: "longtask" })

    const inViewer = (canvas: unknown) =>
      canvas instanceof HTMLCanvasElement && canvas.closest('[aria-label="Image viewer"]') !== null
    let drawing = false
    /** Called on every draw call; the first one opens a frame and the rest of the same task belong to it. */
    const draw = (backend: string, finished: () => Promise<unknown>) => {
      if (drawing) return
      drawing = true
      p.backend = backend
      const frame: Frame = { done: 0, input: p.input, upload: false }
      p.input = 0
      setTimeout(() => {
        drawing = false
        frame.upload = p.upload
        p.upload = false
        void finished().then(() => {
          frame.done = performance.now()
          p.frames.push(frame)
        })
      })
    }

    const gl2 = WebGL2RenderingContext.prototype
    const texImage2D = gl2.texImage2D as (...a: unknown[]) => void
    gl2.texImage2D = function (this: WebGL2RenderingContext, ...a: unknown[]) {
      texImage2D.apply(this, a)
      if (a.length === 6 && inViewer(this.canvas)) p.upload = true
    } as typeof gl2.texImage2D
    const drawArrays = gl2.drawArrays
    gl2.drawArrays = function (...a) {
      drawArrays.apply(this, a)
      if (!inViewer(this.canvas)) return
      draw(
        "webgl2",
        () =>
          new Promise(resolve => {
            const fence = this.fenceSync(this.SYNC_GPU_COMMANDS_COMPLETE, 0)
            this.flush()
            const poll = () => {
              if (!fence || this.getSyncParameter(fence, this.SYNC_STATUS) === this.SIGNALED) resolve(null)
              else setTimeout(poll, 1)
            }
            poll()
          })
      )
    }

    // WebGPU has no DOM types here: only the three methods the probe wraps are described.
    type Queue = { onSubmittedWorkDone(): Promise<unknown>; copyExternalImageToTexture(...a: unknown[]): void }
    type Context = {
      canvas: unknown
      configure(c: { device: { queue: Queue } }): void
      getCurrentTexture(): unknown
    }
    const gpu = globalThis as never as {
      GPUCanvasContext?: { prototype: Context }
      GPUQueue?: { prototype: Queue }
    }
    if (!gpu.GPUCanvasContext || !gpu.GPUQueue) return
    const queues = new WeakMap<object, Queue>()
    const ctx = gpu.GPUCanvasContext.prototype
    const { configure, getCurrentTexture } = ctx
    ctx.configure = function (c) {
      queues.set(this, c.device.queue)
      configure.call(this, c)
    }
    ctx.getCurrentTexture = function () {
      if (inViewer(this.canvas)) draw("webgpu", () => queues.get(this)!.onSubmittedWorkDone())
      return getCurrentTexture.call(this)
    }
    const copy = gpu.GPUQueue.prototype.copyExternalImageToTexture
    gpu.GPUQueue.prototype.copyExternalImageToTexture = function (...a) {
      p.upload = true
      copy.apply(this, a)
    }
  })
}

/**
 * Waits until the Develop canvas has drawn nothing for half a second, then forgets what was recorded.
 * @param page - The page.
 */
export async function settle(page: Page): Promise<void> {
  let last = -1
  await expect
    .poll(
      async () => {
        const n = await page.evaluate(() => (window as never as Probe).__p.frames.length)
        const quiet = n === last
        last = n
        return quiet
      },
      { intervals: [500], timeout: 60_000 }
    )
    .toBe(true)
  await page.evaluate(() => Object.assign((window as never as Probe).__p, { input: 0, upload: false, frames: [] }))
}

/**
 * Time from the input just sent to the first frame that answers it.
 * @param page - The page, settled before the input.
 * @param upload - Only a frame that shows another photo counts.
 * @returns Milliseconds.
 */
export async function responseMs(page: Page, upload = false): Promise<number> {
  const found = await page.waitForFunction(
    up => {
      const { frames, input } = (window as never as Probe).__p
      const from = frames.find(f => f.input)?.input ?? input
      const shown = from ? frames.find(f => f.done > from && (!up || f.upload)) : undefined
      return shown ? shown.done - from : null
    },
    upload,
    { timeout: 60_000 }
  )
  return (await found.jsonValue())!
}

/**
 * What a drag looked like since `start`.
 * @param page - The page.
 * @param start - `performance.now()` when the drag began.
 * @returns The latency of each frame that answered a move, frames per second and long-task time.
 */
export async function dragStats(
  page: Page,
  start: number
): Promise<{ latency: number[]; fps: number; longTaskMs: number }> {
  return page.evaluate(t => {
    const p = (window as never as Probe).__p
    const frames = p.frames.filter(f => f.input)
    const first = frames[0]
    const last = frames.at(-1)
    return {
      latency: frames.map(f => f.done - f.input),
      fps: first && last && last !== first ? ((frames.length - 1) / (last.done - first.done)) * 1000 : 0,
      longTaskMs: p.long.filter(l => l.at >= t).reduce((a, l) => a + l.ms, 0)
    }
  }, start)
}
