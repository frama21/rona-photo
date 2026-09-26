import type { StoreApi } from "zustand"
import type { AppStore } from "@/app/stores/index"

export interface UpdateHost {
  getState: StoreApi<AppStore>["getState"]
  subscribe: StoreApi<AppStore>["subscribe"]
}
