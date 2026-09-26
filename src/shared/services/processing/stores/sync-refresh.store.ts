import { create } from "zustand"
import type { SyncRefreshStatus } from "../types/sync-refresh.types"

/** Per-photo status of the post-sync thumbnail refresh (sync-refresh.service); absent = nothing to show. */
export const useSyncRefreshStore = create<{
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
