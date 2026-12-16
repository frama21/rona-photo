/**
 * ONNX Runtime Web session manager (TDD §8.2, Phase 3).
 * Models load lazily through the model store, which keeps them on the device
 * for offline use (FR-SYS-001), and sessions are reused across inferences.
 */

import * as ortTypes from "onnxruntime-web"
import { reporter } from "./operation-reporter.service"
import { aiConfig } from "./ai-config.service"
import { loadModelBytes } from "./model-store.service"
import type { Ort } from "@/core/ai/types"

let ortPromise: Promise<Ort> | null = null

/**
 * Loads ONNX Runtime Web once, configured for same-origin WASM, threads when cross-origin isolated, and a proxy worker.
 * @returns The ORT module.
 */
async function loadOrt(): Promise<Ort> {
  ortPromise ??= import("onnxruntime-web").then(async ort => {
    if (aiConfig.ortWasm) ort.env.wasm.wasmPaths = await aiConfig.ortWasm()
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
        const [ort, modelBuffer] = await Promise.all([loadOrt(), loadModelBytes(modelName)])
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
