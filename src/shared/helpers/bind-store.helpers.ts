import { useStore, type UseBoundStore } from "zustand"
import type { StoreApi } from "zustand/vanilla"

/**
 * The React hook of a vanilla store (ADR-0058): the one place a store meets React. The same shape zustand's `create`
 * returns, so callers use `useX(selector)` and `useX.getState()` alike.
 * @param store - A `createStore` store, with whatever its middleware added.
 * @returns The hook, carrying the store's API.
 */
export function bindStore<S extends Pick<StoreApi<unknown>, "getState" | "getInitialState" | "subscribe">>(
  store: S
): UseBoundStore<S> {
  /**
   * Watches the store.
   * @param selector - Picks the part to watch; the whole state when omitted.
   * @returns The picked part.
   */
  const useBound = <U>(selector?: (state: ReturnType<S["getState"]>) => U): U =>
    // `undefined` falls through to zustand's default identity selector.
    useStore(store, selector as (state: unknown) => U)
  return Object.assign(useBound, store) as unknown as UseBoundStore<S>
}
