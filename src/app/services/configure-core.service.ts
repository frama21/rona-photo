/** Hands core what it must not know itself: the interface's words, asset addresses and the build mode (ADR-0058). */
import { configureAi } from "@/core/ai"
import { IdbWriteError } from "@/core/storage/services"
import { timing } from "@/core/stores"
import { t } from "@/shared/i18n"

/** Call once, before the app uses the engine. */
export function configureCore(): void {
  configureAi({
    modelsBase: (import.meta.env.VITE_MODELS_BASE_URL as string | undefined) || undefined,
    ortWasm: () => import("./ort-wasm.service").then(m => m.ortWasmUrls())
  })
  IdbWriteError.describe = reason => t("storage.idb-write-failed", { reason })
  if (import.meta.env.DEV)
    timing.dev = {
      sample: s => {
        const g = globalThis as unknown as { __ronaImportPerf?: (typeof s)[] }
        g.__ronaImportPerf ??= []
        g.__ronaImportPerf.push(s)
      },
      mark: name => performance.mark(`import:${name}`)
    }
}
