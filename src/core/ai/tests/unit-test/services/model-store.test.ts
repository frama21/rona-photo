/** The one copy of each model on the device: old caches are reused, only a changed model is downloaded (ADR-0058). */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import type { ModelEntry } from "../../../types/model-manifest.types"

/** What the build ships: name → entry. A test changes it to stand for a release with a new model. */
const manifest = {} as Record<string, ModelEntry>
await mockModule("@/core/ai/helpers/model-manifest.helpers", () => ({
  modelEntry: (name: string) => manifest[name]
}))
await mockModule("onnxruntime-web", () => ({
  env: { wasm: {} },
  InferenceSession: { create: async () => ({ inputNames: ["in"], release: async () => undefined }) }
}))

/** Cache Storage in memory. */
const stored = new Map<string, Map<string, ArrayBuffer>>()
const absolute = (input: unknown): string =>
  new URL(typeof input === "string" ? input : (input as { url: string }).url, "https://rona.test").href
const cacheStorage = {
  has: async (name: string) => stored.has(name),
  keys: async () => [...stored.keys()],
  open: async (name: string) => {
    const entries = stored.get(name) ?? new Map<string, ArrayBuffer>()
    stored.set(name, entries)
    return {
      match: async (key: unknown) => {
        const bytes = entries.get(absolute(key))
        return bytes && new Response(bytes.slice(0))
      },
      put: async (key: unknown, response: Response) =>
        void entries.set(absolute(key), await response.arrayBuffer()),
      delete: async (key: unknown) => entries.delete(absolute(key)),
      keys: async () => [...entries.keys()].map(url => ({ url }))
    }
  }
}

/** The server: file name → content; every download is recorded. */
const served = new Map<string, string>()
let online = true
const downloads: string[] = []
const fetchStub = async (url: string, init?: RequestInit): Promise<Response> => {
  if (!online) throw new TypeError("offline")
  const name = new URL(url, "https://rona.test").pathname.split("/").pop()!.replace(".onnx", "")
  const body = served.get(name)
  if (body === undefined) return new Response(null, { status: 404 })
  if (init?.method === "HEAD") return new Response(null)
  downloads.push(name)
  return new Response(bytes(body))
}

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer
const text = (buffer: ArrayBuffer): string => new TextDecoder().decode(buffer)
/** Every cached copy, as "cache path". */
const copies = (): string[] =>
  [...stored].flatMap(([cache, entries]) => [...entries.keys()].map(u => `${cache} ${new URL(u).pathname}`)).sort()
/** A copy left by an earlier release. */
function seed(cache: string, path: string, content: string): void {
  const entries = stored.get(cache) ?? new Map<string, ArrayBuffer>()
  entries.set(absolute(path), bytes(content))
  stored.set(cache, entries)
}

/** Ships `content` as the model `name`: on the server and in the manifest. */
async function release(name: string, content: string): Promise<string> {
  const { sha256Hex } = await import("../../../services/model-integrity.service")
  const sha256 = await sha256Hex(bytes(content))
  manifest[name] = { file: `${name}.onnx`, version: 1, size: content.length, sha256 } as ModelEntry
  served.set(name, content)
  return sha256
}

const store = () => import("../../../services/model-store.service")

beforeEach(async () => {
  resetModules()
  stored.clear()
  served.clear()
  downloads.length = 0
  online = true
  for (const name of Object.keys(manifest)) delete manifest[name]
  stubGlobal("caches", cacheStorage)
  stubGlobal("fetch", fetchStub)
})
afterEach(() => unstubAllGlobals())

describe("the model store", () => {
  it("downloads once, keeps one copy by name and hash, then works offline", async () => {
    const sha = await release("denoise", "weights")
    const { loadModelBytes, isModelAvailable } = await store()
    expect(text(await loadModelBytes("denoise"))).toBe("weights")
    expect(copies()).toEqual([`rona-models /rona-model/denoise/${sha}`])
    online = false
    expect(await isModelAvailable("denoise")).toBe(true)
    expect(text(await loadModelBytes("denoise"))).toBe("weights")
    expect(downloads).toEqual(["denoise"])
  })

  it("reuses the copies of the old caches without a download and removes the duplicate", async () => {
    const sha = await release("denoise", "weights")
    seed("rona-models", "/models/denoise.onnx?v=1", "weights")
    seed("rona-ai-assets", "/models/denoise.onnx?v=1", "weights")
    seed("rona-ai-assets", "/assets/other.wasm", "kept")
    online = false
    const { loadModelBytes, isModelAvailable } = await store()
    expect(await isModelAvailable("denoise")).toBe(true)
    expect(text(await loadModelBytes("denoise"))).toBe("weights")
    expect(copies()).toEqual(["rona-ai-assets /assets/other.wasm", `rona-models /rona-model/denoise/${sha}`])
    expect(downloads).toEqual([])
  })

  it("an update downloads only the model that changed", async () => {
    await release("denoise", "weights")
    const u2 = await release("u2netp", "unchanged")
    const { loadModelBytes } = await store()
    await loadModelBytes("denoise")
    await loadModelBytes("u2netp")
    const next = await release("denoise", "better weights")
    await loadModelBytes("denoise")
    await loadModelBytes("u2netp")
    expect(downloads).toEqual(["denoise", "u2netp", "denoise"])
    expect(copies()).toEqual([`rona-models /rona-model/denoise/${next}`, `rona-models /rona-model/u2netp/${u2}`])
  })

  it("keeps the old version until the new one is downloaded and passed its check", async () => {
    await release("denoise", "better weights")
    seed("rona-models", "/models/denoise.onnx?v=1", "weights")
    const { loadModelBytes, isModelAvailable } = await store()
    online = false
    expect(await isModelAvailable("denoise")).toBe(false)
    await expect(loadModelBytes("denoise")).rejects.toThrow()
    online = true
    served.set("denoise", "tampered bytes")
    await expect(loadModelBytes("denoise")).rejects.toThrow(/does not match/)
    expect(copies()).toEqual(["rona-models /models/denoise.onnx"])
    served.set("denoise", "better weights")
    await loadModelBytes("denoise")
    expect(copies()).toEqual([`rona-models /rona-model/denoise/${manifest.denoise.sha256}`])
  })

  it.each([
    ["its own copy", (sha: string) => `/rona-model/denoise/${sha}`],
    ["an old cache's copy", () => "/models/denoise.onnx?v=1"]
  ])("a damaged file (%s) is fetched again from the server", async (_name, path) => {
    const sha = await release("denoise", "weights")
    seed("rona-models", path(sha), "wEights")
    const { loadModelBytes } = await store()
    expect(text(await loadModelBytes("denoise"))).toBe("weights")
    expect(downloads).toEqual(["denoise"])
    expect(copies()).toEqual([`rona-models /rona-model/denoise/${sha}`])
    online = false
    expect(text(await loadModelBytes("denoise"))).toBe("weights")
  })

  it("two features asking at once cause one download", async () => {
    await release("denoise", "weights")
    const { aiSessions } = await import("../../../services/ai-session.service")
    const [a, b] = await Promise.all([aiSessions.loadModel("denoise"), aiSessions.loadModel("denoise", "Denoise")])
    expect(a).toBe(b)
    expect(downloads).toEqual(["denoise"])
  })

  it("a model the server does not have is not available", async () => {
    const { isModelAvailable } = await store()
    expect(await isModelAvailable("denoise")).toBe(false)
  })

  it("takes the models from the app's other location when it names one", async () => {
    await release("denoise", "weights")
    const { configureAi } = await import("../../../services/ai-config.service")
    const { modelUrl } = await store()
    expect(modelUrl("denoise")).toContain("denoise")
    expect(modelUrl("denoise")).not.toContain("?v=")
    configureAi({ modelsBase: "https://cdn.test/m/" })
    expect(modelUrl("denoise")).toBe("https://cdn.test/m/denoise.onnx?v=1")
  })
})
