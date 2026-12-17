import { createStore } from "zustand/vanilla"
import { bindStore } from "@/shared/helpers"
import type { SyncRefreshStatus } from "../types"

/** Per-photo status of the post-sync thumbnail refresh (sync-refresh.service); absent = nothing to show. */
export const useSyncRefreshStore = bindStore(
  createStore<{
    status: Record<string, SyncRefreshStatus>
    set: (ids: string[], status: SyncRefreshStatus | null) => void
  }>(set => ({
    status: {},
    set: (ids, status) =>
      set(s => {
        const next = { ...s.status }
        for (const id of ids) {
          if (status) next[id] = status
          else delete next[id]
        }
        return { status: next }
      })
  }))
)
