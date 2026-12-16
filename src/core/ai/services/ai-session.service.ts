/**
 * ONNX Runtime Web session manager (TDD §8.2, Phase 3).
 * Models load lazily from same-origin /models/, are cached in Cache Storage
 * for offline use (FR-SYS-001), and sessions are reused across inferences.
 */

import * as ortTypes from "onnxruntime-web"
import ortJsepMjsUrl from "onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs?url"
import ortJsepWasmUrl from "onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url"
import { errorMessage } from "@/core/helpers"
import { reporter } from "./operation-reporter.service"
import { modelEntry } from "@/core/ai/helpers"
import { ModelIntegrityError, verifyModelBytes } from "./model-integrity.service"
import { MODELS_BASE, MODEL_CACHE } from "@/core/ai/constants/ai-session.constants"
import type { Ort } from "@/core/ai/types"

/**
 * Cache-busting version per model, from the manifest (`pnpm models:manifest` bumps it when a file's hash changes). The
 * runtime cache is CacheFirst on a static filename, so replacing a `.onnx` in place would never reach users who already
 * cached it: the versioned URL is a new cache key, and stale versions of the same model are pruned on fetch.
 * @param modelName - The model name.
 * @returns The version string.
 */
const modelVersion = (modelName: string): string => String(modelEntry(modelName)?.version ?? 1)

/**
 * The model's versioned URL.
 * @param modelName - The model name.
 * @returns The URL.
 */
function modelUrl(modelName: string): string {
  return `${MODELS_BASE}${modelName}.onnx?v=${modelVersion(modelName)}`
}

let ortPromise: Promise<Ort> | null = null

/**
 * Loads ONNX Runtime Web once, configured for same-origin WASM, threads when cross-origin isolated, and a proxy worker.
 * @returns The ORT module.
 */
async function loadOrt(): Promise<Ort> {
  ortPromise ??= import("onnxruntime-web").then(ort => {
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
  return ortPromise
}

/**
 * Downloads a model, from the runtime cache when present (older versions are evicted).
 * @param modelName - The model name.
 * @returns The model's bytes.
 */
async function fetchModel(modelName: string): Promise<ArrayBuffer> {
  if ("caches" in self) {
    try {
      return await fetchModelCached(modelName)
    } catch (err) {
      if (err instanceof ModelIntegrityError || errorMessage(err).includes("HTTP")) throw err
      // Cache API unavailable — plain fetch below
    }
  }
  const response = await fetch(modelUrl(modelName))
  if (!response.ok) throw new Error(`Model download failed (HTTP ${response.status})`)
  const bytes = await response.arrayBuffer()
  await verifyOnce(modelName, bytes)
  return bytes
}

/**
 * Returns the verified cached bytes of a model, dropping a damaged or foreign entry.
 * @param cache - The model cache.
 * @param modelName - The model name.
 * @param url - The model URL.
 * @returns The bytes, or null when there is no usable entry.
 */
async function readCachedModel(cache: Cache, modelName: string, url: string): Promise<ArrayBuffer | null> {
  const hit = await cache.match(url)
  if (!hit) return null
  const bytes = await hit.arrayBuffer()
  try {
    await verifyOnce(modelName, bytes)
    return bytes
  } catch (err) {
    // A damaged or foreign cache entry: drop it and fetch a fresh copy (verified below)
    if (!(err instanceof ModelIntegrityError)) throw err
    await cache.delete(url)
    return null
  }
}

/**
 * Downloads a model through the runtime cache (throws when the Cache API is unavailable).
 * @param modelName - The model name.
 * @returns The model's bytes.
 */
async function fetchModelCached(modelName: string): Promise<ArrayBuffer> {
  const url = modelUrl(modelName)
  const versionTag = `v=${modelVersion(modelName)}`
  const cache = await caches.open(MODEL_CACHE)
  const cached = await readCachedModel(cache, modelName, url)
  if (cached) return cached
  // A version bump changed the URL — evict stale versions of THIS model so
  // the cache doesn't accumulate old binaries.
  for (const req of await cache.keys()) {
    if (req.url.includes(`${modelName}.onnx`) && !req.url.includes(versionTag)) {
      await cache.delete(req)
    }
  }
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Model download failed (HTTP ${response.status})`)
  const bytes = await response.clone().arrayBuffer()
  await verifyOnce(modelName, bytes) // fail closed before caching or using it
  await cache.put(url, response)
  return bytes
}

/** Models already verified in this session (hashing a 30 MB model twice is wasted work). */
const verified = new Set<string>()

/**
 * Verifies a model's size and SHA-256 against the manifest, once per model per session.
 * @param modelName - The model name.
 * @param bytes - The model's bytes.
 */
async function verifyOnce(modelName: string, bytes: ArrayBuffer): Promise<void> {
  if (verified.has(modelName)) return
  await verifyModelBytes(modelName, bytes)
  verified.add(modelName)
}

class AISessionManager {
  private readonly sessions = new Map<string, ortTypes.InferenceSession>()
  /** Settles when the inferences running on a session ended: it is released only then. */
  private readonly busy = new WeakMap<ortTypes.InferenceSession, Promise<unknown>>()
  private readonly loading = new Map<string, Promise<ortTypes.InferenceSession>>()

  /**
   * Loads (and verifies) a model's inference session, reusing a loaded or loading one; shows progress under `label`.
   * @param modelName - The model name.
   * @param label - The status-bar label.
   * @returns The inference session.
   */
  async loadModel(modelName: string, label = modelName): Promise<ortTypes.InferenceSession> {
    const existing = this.sessions.get(modelName)
    if (existing) return existing
    const inFlight = this.loading.get(modelName)
    if (inFlight) return inFlight

    const opId = `ai-load-${modelName}`
    reporter.startOperation(opId, `Loading ${label} model…`)

    const promise = (async () => {
      try {
        const [ort, modelBuffer] = await Promise.all([loadOrt(), fetchModel(modelName)])
        const session = await ort.InferenceSession.create(modelBuffer, {
          executionProviders: ["wasm"],
          graphOptimizationLevel: "all"
        })
        this.sessions.set(modelName, session)
        reporter.completeOperation(opId)
        return session
      } catch (err) {
        reporter.failOperation(opId, err)
        throw err
      } finally {
        this.loading.delete(modelName)
      }
    })()

    this.loading.set(modelName, promise)
    return promise
  }

  /**
   * Runs inference feeding the first input; returns all outputs.
   * @param modelName - The model name.
   * @param input - The input tensor.
   * @returns The outputs by name.
   */
  async run(modelName: string, input: ortTypes.Tensor): Promise<Record<string, ortTypes.Tensor>> {
    let session = await this.loadModel(modelName)
    // Released while this call waited for it: load it again.
    while (this.sessions.get(modelName) !== session) session = await this.loadModel(modelName)
    const feeds: Record<string, ortTypes.Tensor> = { [session.inputNames[0]]: input }
    const result = session.run(feeds)
    const busy = Promise.allSettled([this.busy.get(session), result]).then(() => undefined)
    this.busy.set(session, busy)
    return result
  }

  /**
   * Creates a float32 tensor.
   * @param data - The values.
   * @param dims - The tensor shape.
   * @returns The tensor.
   */
  async createTensor(data: Float32Array, dims: number[]): Promise<ortTypes.Tensor> {
    const ort = await loadOrt()
    return new ort.Tensor("float32", data, dims)
  }

  /**
   * Releases one model's session, or all of them, once the inferences running on it ended. A model that is still
   * loading stays: somebody is waiting for it.
   * @param modelName - The model to release; omit for all.
   */
  dispose(modelName?: string): void {
    for (const [name, session] of this.sessions) {
      if (modelName && name !== modelName) continue
      this.sessions.delete(name)
      void Promise.resolve(this.busy.get(session)).then(() => session.release())
    }
  }
}

/** App-wide singleton (models are heavyweight; never load twice). */
export const aiSessions = new AISessionManager()
