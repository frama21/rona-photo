/** AI sessions: a model is released only when no inference uses it any more. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { waitUntil } from "@/test/wait"

/** Sessions created so far; `run` stays open until the test answers it. */
const created: Array<{ run: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn>; answer: () => void }> = []
/** What the next session creation throws, when a test sets it. */
const broken = { with: null as Error | null }
await mockModule("onnxruntime-web", () => ({
  env: { wasm: {} },
  Tensor: class {
    constructor(
      readonly type: string,
      readonly data: Float32Array,
      readonly dims: number[]
    ) {}
  },
  InferenceSession: {
    create: async () => {
      if (broken.with) throw broken.with
      const answers: Array<() => void> = []
      const session = {
        inputNames: ["in"],
        run: vi.fn(() => new Promise(res => answers.push(() => res({ out: "done" })))),
        release: vi.fn(async () => undefined),
        answer: () => answers.shift()?.()
      }
      created.push(session)
      return session
    }
  }
}))
await mockModule("@/core/ai/services/model-integrity.service", () => ({
  ModelIntegrityError: class extends Error {},
  verifyModelBytes: async () => undefined
}))

const tensor = {} as never
const settle = () => new Promise(r => setTimeout(r, 0))

async function loaded() {
  const { aiSessions } = await import("../../../services/ai-session.service")
  await aiSessions.loadModel("m")
  return { aiSessions, session: created[0] }
}

beforeEach(() => {
  resetModules()
  created.length = 0
  broken.with = null
  stubGlobal("fetch", async () => new Response(new ArrayBuffer(4)))
})

describe("configureAi", () => {
  it("loads models and the ONNX Runtime from where the app says", async () => {
    const { configureAi } = await import("../../../services/ai-config.service")
    const urls: string[] = []
    stubGlobal("fetch", async (url: string) => {
      urls.push(url)
      return new Response(new ArrayBuffer(4))
    })
    configureAi({ modelsBase: "https://cdn.test/m/", ortWasm: async () => ({ mjs: "/a.mjs", wasm: "/a.wasm" }) })
    await loaded()
    expect(urls).toEqual(["https://cdn.test/m/m.onnx?v=1"])
    const ort = await import("onnxruntime-web")
    expect(ort.env.wasm.wasmPaths).toEqual({ mjs: "/a.mjs", wasm: "/a.wasm" })
  })
})

describe("aiSessions.loadModel", () => {
  it("reports a failed load to the app and tries again on the next call", async () => {
    const { aiSessions } = await import("../../../services/ai-session.service")
    const { setOperationReporter } = await import("../../../services/operation-reporter.service")
    const calls: unknown[][] = []
    setOperationReporter({
      startOperation: (...a) => calls.push(["start", ...a]),
      completeOperation: (...a) => calls.push(["complete", ...a]),
      failOperation: (...a) => calls.push(["fail", ...a])
    })
    broken.with = new Error("bad graph")
    await expect(aiSessions.loadModel("m", "Denoise")).rejects.toThrow("bad graph")
    broken.with = null
    await aiSessions.loadModel("m")
    expect(calls).toEqual([
      ["start", "ai-load-m", "Loading Denoise model…"],
      ["fail", "ai-load-m", expect.objectContaining({ message: "bad graph" })],
      ["start", "ai-load-m", "Loading m model…"],
      ["complete", "ai-load-m"]
    ])
  })

  it("loads without a reporter registered, and builds float32 tensors", async () => {
    const { aiSessions, session } = await loaded()
    expect(session).toBeDefined()
    const data = new Float32Array([1, 2])
    expect(await aiSessions.createTensor(data, [1, 2])).toMatchObject({ type: "float32", data, dims: [1, 2] })
  })
})

describe("aiSessions.dispose", () => {
  it("releases an idle model at once", async () => {
    const { aiSessions, session } = await loaded()
    aiSessions.dispose("m")
    await settle()
    expect(session.release).toHaveBeenCalledTimes(1)
  })

  it.each([["m"], [undefined]])("waits for every inference in progress (dispose(%s))", async name => {
    const { aiSessions, session } = await loaded()
    const runs = [aiSessions.run("m", tensor), aiSessions.run("m", tensor)]
    await waitUntil(() => expect(session.run).toHaveBeenCalledTimes(2))
    aiSessions.dispose(name)
    session.answer()
    await runs[0]
    await settle()
    expect(session.release).not.toHaveBeenCalled()
    session.answer()
    expect<unknown>(await runs[1]).toEqual({ out: "done" })
    await settle()
    expect(session.release).toHaveBeenCalledTimes(1)
  })

  it("an inference asked for just before the release runs on a fresh session, not on the released one", async () => {
    const { aiSessions, session } = await loaded()
    const result = aiSessions.run("m", tensor)
    aiSessions.dispose()
    await waitUntil(() => expect(created.some(s => s.run.mock.calls.length > 0)).toBe(true))
    expect(session.run).not.toHaveBeenCalled()
    created[1].answer()
    expect<unknown>(await result).toEqual({ out: "done" })
  })
})
