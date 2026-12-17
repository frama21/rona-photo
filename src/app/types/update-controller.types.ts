import type { StoreApi } from "zustand/vanilla"
import type { AppStore } from "@/app/stores"

export interface UpdateHost {
  getState: StoreApi<AppStore>["getState"]
  subscribe: StoreApi<AppStore>["subscribe"]
}
