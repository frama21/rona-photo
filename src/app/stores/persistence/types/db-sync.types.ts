import type { AppStore } from "@/app/stores"

export type { DbWatch } from "@/core/project"

/** The slice of a Zustand store this module needs (the app store satisfies it, tests can fake it). */
export interface PersistedStore {
  getState: () => AppStore
  subscribe: (listener: (state: AppStore, prev: AppStore) => void) => () => void
}
