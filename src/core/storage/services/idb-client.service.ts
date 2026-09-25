/**
 * IndexedDB fallback backend (TDD §6.1) using idb-keyval stores.
 * Keys mirror the OPFS layout: `${projectId}/${...path}/${fileName}`.
 */
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { createStore, get, set, del, keys, type UseStore } from "idb-keyval"

const fileStore: UseStore = createStore("lumen-files", "files")
const kvStore: UseStore = createStore("lumen-kv", "kv")

export const idbFiles = {
  async write(key: string, data: Blob | string): Promise<void> {
    try {
      await set(key, data, fileStore)
    } catch (err) {
      // Safari private browsing rejects Blob writes with a null reason: say what happened instead
      throw new Error(t("storage.idb-write-failed", { reason: errorMessage(err, "") }))
    }
  },
  async read(key: string): Promise<Blob | string | undefined> {
    return get(key, fileStore)
  },
  async delete(key: string): Promise<void> {
    await del(key, fileStore)
  },
  async keysWithPrefix(prefix: string): Promise<string[]> {
    const all = await keys(fileStore)
    return all.filter((k): k is string => typeof k === "string" && k.startsWith(prefix))
  },
  async deleteWithPrefix(prefix: string): Promise<void> {
    const matched = await this.keysWithPrefix(prefix)
    await Promise.all(matched.map(k => del(k, fileStore)))
  }
}

export const idbKV = {
  async get<T>(key: string): Promise<T | undefined> {
    return get(key, kvStore)
  },
  async set(key: string, value: unknown): Promise<void> {
    await set(key, value, kvStore)
  },
  async delete(key: string): Promise<void> {
    await del(key, kvStore)
  }
}
