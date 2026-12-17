/** `createRenderer`: which backend a preference yields, and that a WebGPU failure is never fatal. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { fakeWebGPU } from "../../../../test/render-fake-gpu"
import { fakeGl } from "../../../../test/render-fake-gl"

/** A canvas that can give either context, in a browser set up as asked. Fresh modules: the decisions are cached. */
async function setup(webgpu: Parameters<typeof fakeWebGPU>[0] = {}, webgl = true) {
  resetModules()
  const gpu = fakeWebGPU(webgpu)
  const gl = fakeGl()
  const canvas = {
    width: 4,
    height: 4,
    getContext: (type: string) =>
      type === "webgpu" ? gpu.canvas.getContext("webgpu") : webgl ? gl.canvas.getContext(type as "webgl2") : null
  } as unknown as HTMLCanvasElement
  const { createRenderer } = await import("../../services/renderer.service")
  return { gpu, canvas, createRenderer }
}

afterEach(() => unstubAllGlobals())

describe("createRenderer", () => {
  it("uses WebGL2 when asked to, without touching WebGPU", async () => {
    const { gpu, canvas, createRenderer } = await setup()
    expect((await createRenderer(canvas, "webgl2"))?.backend).toBe("webgl2")
    expect(gpu.gpu.requestAdapter).not.toHaveBeenCalled()
  })

  it.each(["webgpu", "auto"] as const)(
    "gives a ready WebGPU renderer for %s where the device works",
    async pref => {
      const { canvas, createRenderer } = await setup()
      const r = await createRenderer(canvas, pref)
      expect([r?.backend, r?.isAvailable]).toEqual(["webgpu", true])
    }
  )

  it.each([
    ["webgpu", { adapter: false }],
    ["webgpu", { deviceError: true }],
    ["auto", { adapter: false }],
    ["auto", { deviceError: true }]
  ] as const)("falls back to WebGL2 for %s when WebGPU fails (%j)", async (pref, init) => {
    const { canvas, createRenderer } = await setup(init)
    expect((await createRenderer(canvas, pref))?.backend).toBe("webgl2")
  })

  it("decides `auto` once per page", async () => {
    const { gpu, canvas, createRenderer } = await setup({ adapter: false })
    await createRenderer(canvas, "auto")
    await createRenderer(canvas, "auto")
    expect(gpu.gpu.requestAdapter).toHaveBeenCalledTimes(1)
  })

  it("is null when neither backend can initialise", async () => {
    const { canvas, createRenderer } = await setup({ adapter: false }, false)
    expect(await createRenderer(canvas, "auto")).toBeNull()
  })
})

describe("detectWebGPU", () => {
  beforeEach(() => resetModules())
  const detect = async () => (await import("../../services/webgpu-support.service")).detectWebGPU()

  it.each([
    ["no navigator.gpu", {}, false],
    ["no adapter", { gpu: { requestAdapter: async () => null } }, false],
    [
      "a request that throws",
      { gpu: { requestAdapter: async () => Promise.reject(new Error("blocked")) } },
      false
    ],
    ["an adapter", { gpu: { requestAdapter: async () => ({}) } }, true]
  ])("answers for %s", async (_why, navigator, expected) => {
    stubGlobal("navigator", navigator)
    expect(await detect()).toBe(expected)
  })
})
