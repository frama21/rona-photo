import type { StateCreator } from "zustand/vanilla"
import type { AppStore, CatalogSlice } from "./stores.types"

/** Creates one slice of the global store (immer middleware). */
export type SliceCreator<S> = StateCreator<AppStore, [["zustand/immer", never]], [], S>

/** A catalog slice part: a subset of the catalog slice's state and actions, composed by `catalog.store`. */
export type CatalogPart<K extends keyof CatalogSlice> = SliceCreator<Pick<CatalogSlice, K>>
