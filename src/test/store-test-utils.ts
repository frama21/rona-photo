import { vi } from "vitest"
import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "./factories"

/** Records what would be persisted; the real storage backend needs OPFS/IndexedDB. */
export const writeProjectDB = vi.fn(async () => ({ backedUp: true }))
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    opfsProjectDir: async () => null,
    projectDBVersion: async (_id: string, folder?: FileSystemDirectoryHandle | null) =>
      folder ? String((await (await folder.getFileHandle(".rona-db.json")).getFile()).lastModified) : null,
    readProjectDB: async () => null,
    writeConflictCopy: async () => "copy.json",
    get writeProjectDB() {
      return writeProjectDB
    }
  }
}))

/** Puts the singleton store back to its initial state and loads `ids` as a fresh project. */
export function resetStore(ids: string[] = []) {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.getState().catalog.setProject({
    id: "p1",
    name: "Test",
    mode: "opfs",
    settings: { mode: "opfs", previewResolution: 1920, writeSidecars: true },
    createdAt: "2026-01-01T00:00:00.000Z",
    images: ids.map(id => makeImageRecord(id)),
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    thumbSigs: {}
  })
  writeProjectDB.mockClear()
  return useAppStore
}
