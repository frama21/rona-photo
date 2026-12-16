import { createStore } from "zustand/vanilla"
import { bindStore } from "@/shared/helpers"

/** Chrome's install offer (`beforeinstallprompt`, not in the DOM typings) and whether RONA already runs installed (Settings > About > Install RONA). */
export const useInstallStore = bindStore(
  createStore<{
    offer: (Event & { prompt: () => Promise<void> }) | null
    installed: boolean
  }>(() => ({
    offer: null,
    installed: false
  }))
)

/** Listens for the install offer and the install itself. Call once at start-up, before the offer can fire. */
export function watchInstall(): void {
  useInstallStore.setState({ installed: matchMedia("(display-mode: standalone)").matches })
  window.addEventListener("beforeinstallprompt", e =>
    useInstallStore.setState({ offer: e as Event & { prompt: () => Promise<void> } })
  )
  window.addEventListener("appinstalled", () => useInstallStore.setState({ offer: null, installed: true }))
}

/**
 * Shows the browser's install prompt. The offer is single-use, so it is dropped either way.
 * @returns False when the browser has made no offer (the caller says where its own install option is).
 */
export async function promptInstall(): Promise<boolean> {
  const { offer } = useInstallStore.getState()
  if (!offer) return false
  useInstallStore.setState({ offer: null })
  await offer.prompt().catch(() => undefined) // dismissed or refused: not an error
  return true
}
