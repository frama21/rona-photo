import type { StoreApi } from "zustand"
import type { AppStore } from "@/app/stores"

export type Store = Pick<StoreApi<AppStore>, "getState" | "subscribe">
