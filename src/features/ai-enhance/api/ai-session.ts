/**
 * ONNX Runtime Web session manager (TDD §8.2, Phase 3).
 * Models load lazily from same-origin /models/, are cached in Cache Storage
 * for offline use (FR-SYS-001), and sessions are reused across inferences.
 */
import type * as ortTypes from "onnxruntime-web"
// Vite-managed same-origin URLs for the ORT wasm backend (works in dev & build;
// a public/-dir copy would get wrapped by Vite's ?import analysis in dev).
import ortJsepMjsUrl from "onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs?url"
import ortJsepWasmUrl from "onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url"
import { useAppStore } from "@app/store"

const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE_URL as string | undefined) ?? "/models/"
const MODEL_CACHE = "lumen-models"

/**
 * Cache-busting versions per model. The runtime cache is CacheFirst on a static
 * filename, so replacing a `.onnx` in place would never reach users who already
 * cached it. Bump the version here (and ship the new file) to force a one-time
 * re-download: the versioned URL is a new cache key, and stale versions of the
 * same model are pruned on fetch. Default "1" for models not listed.
 */
const MODEL_VERSIONS: Record<string, string> = {
  denoise: "1",
  "superres-x2": "1",
  "superres-x4": "1",
  "segment-subject": "1",
  "segment-background": "1",
  "segment-sky": "1"
}

function modelUrl(modelName: string): string {
  return `${MODELS_BASE}${modelName}.onnx?v=${MODEL_VERSIONS[modelName] ?? "1"}`
}

type Ort = typeof ortTypes

let ortPromise: Promise<Ort> | null = null

async function loadOrt(): Promise<Ort> {
  if (!ortPromise) {
    ortPromise = import("onnxruntime-web").then(ort => {
      ort.env.wasm.wasmPaths = { mjs: ortJsepMjsUrl, wasm: ortJsepWasmUrl }
      // Threads need cross-origin isolation (COOP: same-origin + COEP: require-corp),
      // set in dev by vite.config.ts and in prod by firebase.json. When it's absent
      // ORT clamps to a single thread on its own, so this stays safe either way.
      ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 2)
      // Run inference in a worker so the main thread stays responsive: without
      // this, ORT's threaded wasm blocks the UI (Atomics.wait) for the whole of
      // each tile — freezing editing and starving the status-bar Cancel click.
      ort.env.wasm.proxy = true
      return ort
    })
  }
  return ortPromise
}

async function fetchModel(modelName: string): Promise<ArrayBuffer> {
  const url = modelUrl(modelName)
  const versionTag = `v=${MODEL_VERSIONS[modelName] ?? "1"}`

  if ("caches" in self) {
    try {
      const cache = await caches.open(MODEL_CACHE)
      const hit = await cache.match(url)
      if (hit) return hit.arrayBuffer()
      // A version bump changed the URL — evict stale versions of THIS model so
      // the cache doesn't accumulate old binaries.
      for (const req of await cache.keys()) {
        if (req.url.includes(`${modelName}.onnx`) && !req.url.includes(versionTag)) {
          await cache.delete(req)
        }
      }
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Model download failed (HTTP ${response.status})`)
      await cache.put(url, response.clone())
      return response.arrayBuffer()
    } catch (err) {
      if ((err as Error).message.includes("HTTP")) throw err
      // Cache API unavailable — plain fetch below
    }
  }
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Model download failed (HTTP ${response.status})`)
  return response.arrayBuffer()
}

export class AISessionManager {
  private sessions = new Map<string, ortTypes.InferenceSession>()
  private loading = new Map<string, Promise<ortTypes.InferenceSession>>()

  async loadModel(modelName: string, label = modelName): Promise<ortTypes.InferenceSession> {
    const existing = this.sessions.get(modelName)
    if (existing) return existing
    const inFlight = this.loading.get(modelName)
    if (inFlight) return inFlight

    const status = useAppStore.getState().status
    const opId = `ai-load-${modelName}`
    status.startOperation(opId, `Loading ${label} model…`)

    const promise = (async () => {
      try {
        const [ort, modelBuffer] = await Promise.all([loadOrt(), fetchModel(modelName)])
        const session = await ort.InferenceSession.create(modelBuffer, {
          // WebGPU runs inference on the iGPU (fast path on GPU-less laptops and
          // mobile); ORT falls back to the wasm (CPU) EP where WebGPU is absent
          // (e.g. older iOS Safari). Both ship in the same jsep build wired below.
          executionProviders: ["webgpu", "wasm"],
          graphOptimizationLevel: "all"
        })
        this.sessions.set(modelName, session)
        useAppStore.getState().status.completeOperation(opId)
        return session
      } catch (err) {
        useAppStore.getState().status.failOperation(opId, (err as Error).message)
        throw err
      } finally {
        this.loading.delete(modelName)
      }
    })()

    this.loading.set(modelName, promise)
    return promise
  }

  /** Runs inference feeding the first input; returns all outputs. */
  async run(modelName: string, input: ortTypes.Tensor): Promise<Record<string, ortTypes.Tensor>> {
    const session = await this.loadModel(modelName)
    const feeds: Record<string, ortTypes.Tensor> = { [session.inputNames[0]]: input }
    return session.run(feeds)
  }

  async createTensor(data: Float32Array, dims: number[]): Promise<ortTypes.Tensor> {
    const ort = await loadOrt()
    return new ort.Tensor("float32", data, dims)
  }

  dispose(modelName?: string): void {
    if (modelName) {
      void this.sessions.get(modelName)?.release()
      this.sessions.delete(modelName)
    } else {
      for (const session of this.sessions.values()) void session.release()
      this.sessions.clear()
    }
  }
}

/** App-wide singleton (models are heavyweight; never load twice). */
export const aiSessions = new AISessionManager()
