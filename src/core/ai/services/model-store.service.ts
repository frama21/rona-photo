/**
 * The models on this device (ADR-0058): one copy each in Cache Storage, under the model's name and SHA-256, so an
 * update downloads only what changed. Copies left by earlier releases are reused. An old or duplicate copy goes away
 * only once the current one is in place and has passed its check.
 */

import { aiConfig } from "./ai-config.service"
import { verifyModelBytes } from "./model-integrity.service"
import { modelEntry } from "@/core/ai/helpers"
import { MODEL_CACHE, MODEL_URLS, OLD_MODEL_CACHES } from "@/core/ai/constants"
import type { CachedCopy } from "@/core/ai/types"

/**
 * Where the model is on the server: the app's other location when it names one, else the file the build emitted.
 * @param name - The model name.
 * @returns The URL.
 */
export function modelUrl(name: string): string {
  const base = aiConfig.modelsBase
  // A file replaced in place at the other location needs a new address to get past the HTTP cache.
  if (base) return `${base}${name}.onnx?v=${modelEntry(name)?.version ?? 1}`
  return MODEL_URLS[name] ?? `${name}.onnx`
}

/**
 * The cache key of the current version of a model.
 * @param name - The model name.
 * @returns The key.
 */
const keyOf = (name: string): string => `/rona-model/${name}/${modelEntry(name)?.sha256 ?? "unlisted"}`

/**
 * Whether bytes are the model this build ships.
 * @param name - The model name.
 * @param bytes - The bytes.
 * @returns True when they pass the check.
 */
const isCurrent = (name: string, bytes: ArrayBuffer): Promise<boolean> =>
  verifyModelBytes(name, bytes).then(
    () => true,
    () => false
  )

/**
 * Every cached copy of one model, in the current cache and in the old ones.
 * @param name - The model name.
 * @returns The copies.
 */
async function copiesOf(name: string): Promise<CachedCopy[]> {
  const copies: CachedCopy[] = []
  for (const cacheName of OLD_MODEL_CACHES) {
    if (!(await caches.has(cacheName))) continue
    const cache = await caches.open(cacheName)
    for (const request of await cache.keys()) {
      const path = new URL(request.url).pathname
      if (path.startsWith(`/rona-model/${name}/`) || path.endsWith(`/${name}.onnx`))
        copies.push({ cache, request, current: cacheName === MODEL_CACHE && path === keyOf(name) })
    }
  }
  return copies
}

/**
 * Stores the model under its key, then drops every other copy of it.
 * @param name - The model name.
 * @param bytes - Its checked bytes; omitted when the current copy is already stored.
 */
async function keep(name: string, bytes?: ArrayBuffer): Promise<void> {
  if (bytes) await (await caches.open(MODEL_CACHE)).put(keyOf(name), new Response(bytes))
  for (const copy of await copiesOf(name)) if (!copy.current) await copy.cache.delete(copy.request)
}

/**
 * The model from this device, moving an old copy under the current key.
 * @param name - The model name.
 * @returns The bytes, or null when no copy here passes the check.
 */
async function fromDevice(name: string): Promise<ArrayBuffer | null> {
  if (!("caches" in self)) return null
  const cache = await caches.open(MODEL_CACHE)
  const hit = await cache.match(keyOf(name))
  if (hit) {
    const bytes = await hit.arrayBuffer()
    if (await isCurrent(name, bytes)) {
      await keep(name).catch(() => undefined)
      return bytes
    }
    await cache.delete(keyOf(name)) // damaged
  }
  for (const copy of await copiesOf(name)) {
    const bytes = await (await copy.cache.match(copy.request))?.arrayBuffer()
    if (bytes && (await isCurrent(name, bytes))) {
      await keep(name, bytes).catch(() => undefined) // full storage: it stays where it is
      return bytes
    }
  }
  return null
}

/**
 * The model's bytes, checked against the manifest: from this device, else downloaded once and kept here.
 * @param name - The model name.
 * @returns The bytes.
 */
export async function loadModelBytes(name: string): Promise<ArrayBuffer> {
  // A browser that refuses Cache Storage still runs the model, it just downloads it again next time.
  const local = await fromDevice(name).catch(() => null)
  if (local) return local
  // Not through the HTTP cache: a damaged copy there would come back, and this cache is the one copy.
  const response = await fetch(modelUrl(name), { cache: "no-store" })
  if (!response.ok) throw new Error(`Model download failed (HTTP ${response.status})`)
  const bytes = await response.arrayBuffer()
  await verifyModelBytes(name, bytes)
  await keep(name, bytes).catch(() => undefined) // full storage: the older copy stays
  return bytes
}

/**
 * Whether a model can be used now: its current version is on this device, or the server has it. Downloads nothing.
 * @param name - The model name.
 * @returns True when it can.
 */
export async function isModelAvailable(name: string): Promise<boolean> {
  /**
   * The current copy on this device.
   * @returns The cached response, or undefined.
   */
  const kept = async (): Promise<unknown> => (await caches.open(MODEL_CACHE)).match(keyOf(name))
  if ("caches" in self && (await kept().catch(() => undefined))) return true
  const served = await fetch(modelUrl(name), { method: "HEAD" }).then(
    response => response.ok,
    () => false
  )
  // Offline, a copy from an earlier release may still be the current one.
  return served || (await fromDevice(name).catch(() => null)) !== null
}
