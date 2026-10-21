import type { CatalogSlice } from "./stores.types"

/** The part of the catalog a removal reads and a restore writes. */
export type CatalogState = Pick<CatalogSlice, "projectId" | "images" | "collections" | "thumbSigs">
