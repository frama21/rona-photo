/** Application bootstrap (TDD §3.1 app/init). */
import { initStorage } from "@shared/api/storage"
import { getProjectDirHandle } from "@features/catalog"
import { useAppStore } from "@shared/store"
import { startHistorySync } from "./routing"
import { flushProjectSave, registerDirHandleResolver, startPersistence } from "./persistence"

export function initApp(): void {
  void initStorage()

  // The store knows nothing about saving: persistence subscribes to it (SRS-ARC-007).
  registerDirHandleResolver(getProjectDirHandle)
  startPersistence(useAppStore)
  startHistorySync(useAppStore)

  // Flush pending project writes when the tab closes (TDD §4.3)
  window.addEventListener("beforeunload", () => {
    flushProjectSave()
  })

  // PWA service worker (vite-plugin-pwa virtual module; absent in dev)
  if (import.meta.env.PROD) {
    import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true })).catch(() => undefined)
  }
}
