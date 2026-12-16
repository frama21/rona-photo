/** AI sessions: a model is released only when no inference uses it any more. */
import { beforeEach, describe, expect, it, vi } from "vitest"

/** Sessions created so far; `run` stays open until the test answers it. */
const created: Array<{ run: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn>; answer: () => void }> = []
vi.mock("onnxruntime-web", () => ({
  env: { wasm: {} },
  InferenceSession: {
    create: async () => {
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
vi.mock("@/core/ai/services/model-integrity.service", () => ({
  ModelIntegrityError: class extends Error {},
  verifyModelBytes: async () => undefined
}))

const tensor = {} as never
const settle = () => new Promise(r => setTimeout(r, 0))

async function loaded() {
  const { aiSessions } = await import("@/core/ai/services/ai-session.service")
  await aiSessions.loadModel("m")
  return { aiSessions, session: created[0] }
}

beforeEach(() => {
  vi.resetModules()
  created.length = 0
  vi.stubGlobal("fetch", async () => new Response(new ArrayBuffer(4)))
})

describe("configureAi", () => {
  it("loads models and the ONNX Runtime from where the app says", async () => {
    const { configureAi } = await import("@/core/ai/services/ai-config.service")
    const urls: string[] = []
    vi.stubGlobal("fetch", async (url: string) => {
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

describe("aiSessions.dispose", () => {
  it("releases an idle model at once", async () => {
    const { aiSessions, session } = await loaded()
    aiSessions.dispose("m")
    await settle()
    expect(session.release).toHaveBeenCalledOnce()
  })

  it.each([["m"], [undefined]])("waits for every inference in progress (dispose(%s))", async name => {
    const { aiSessions, session } = await loaded()
    const runs = [aiSessions.run("m", tensor), aiSessions.run("m", tensor)]
    await vi.waitFor(() => expect(session.run).toHaveBeenCalledTimes(2))
    aiSessions.dispose(name)
    session.answer()
    await runs[0]
    await settle()
    expect(session.release).not.toHaveBeenCalled()
    session.answer()
    expect(await runs[1]).toEqual({ out: "done" })
    await settle()
    expect(session.release).toHaveBeenCalledOnce()
  })

  it("an inference asked for just before the release runs on a fresh session, not on the released one", async () => {
    const { aiSessions, session } = await loaded()
    const result = aiSessions.run("m", tensor)
    aiSessions.dispose()
    await vi.waitFor(() => expect(created.some(s => s.run.mock.calls.length > 0)).toBe(true))
    expect(session.run).not.toHaveBeenCalled()
    created[1].answer()
    expect(await result).toEqual({ out: "done" })
  })
})
