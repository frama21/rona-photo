import { createStore } from "zustand/vanilla"
import { dedupeMerge } from "../helpers/import.helpers"
import type { ImportState } from "../types"
import { bindStore } from "@/shared/helpers"

/** The Import dialog's state, shared by its parts (drop zone, options, staged list, footer). Never persisted. */
export const useImportStore = bindStore(
  createStore<ImportState>()(set => ({
    files: [],
    includeSubfolders: true,
    readSidecars: true,
    skipDuplicates: false,
    dragOver: false,
    importing: false,
    addFiles: next => set(s => ({ files: dedupeMerge(s.files, next) })),
    clearFiles: () => set({ files: [] }),
    setOption: (key, on) => set({ [key]: on }),
    setDragOver: on => set({ dragOver: on }),
    setImporting: on => set({ importing: on })
  }))
)
