import { createStore } from "zustand/vanilla"
import { getRecentProjects } from "@/shared/services/catalog/services/project-registry.service"
import type { WelcomeState } from "../types"
import { bindStore } from "@/shared/helpers"

/** Welcome's state, shared by its actions, the busy line and the recent list. Never persisted. */
export const useWelcomeStore = bindStore(
  createStore<WelcomeState>()(set => ({
    busy: false,
    recents: [],
    recentsLoaded: false,
    setBusy: busy => set({ busy }),
    refreshRecents: () => {
      getRecentProjects()
        .then(recents => set({ recents, recentsLoaded: true }))
        .catch(() => set({ recents: [], recentsLoaded: true }))
    }
  }))
)
