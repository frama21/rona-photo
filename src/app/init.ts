/** Application bootstrap (TDD §3.1 app/init). */
import { initStorage } from "@shared/api/storage"
import { flushProjectSave } from "@app/store"

export function initApp(): void {
  void initStorage()

  // Flush pending project writes when the tab closes (TDD §4.3)
  window.addEventListener("beforeunload", () => {
    flushProjectSave()
  })

  // PWA service worker (vite-plugin-pwa virtual module; absent in dev)
  if (import.meta.env.PROD) {
    import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true })).catch(() => undefined)
  }
}
