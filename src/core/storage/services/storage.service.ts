/**
 * Storage facade: OPFS primary, IndexedDB fallback (TDD §6.1).
 * All feature code goes through this module — never through the backends directly.
 */

import { assetStorage } from "./asset-storage.service"
import { idbKV } from "./idb-client.service"
import { projectDbStorage } from "./project-db-storage.service"
import { requestPersistentStorage } from "./persistent-storage.service"
import { initStorage, opfs, storageBackend } from "./storage-backend.service"

export { initStorage, requestPersistentStorage, storageBackend }

export const storage = {
  /**
   * The OPFS folder of a project, or null on the IndexedDB fallback.
   * @param projectId - The project id.
   * @returns The folder handle.
   */
  async opfsProjectDir(projectId: string): Promise<FileSystemDirectoryHandle | null> {
    await initStorage()
    return storageBackend() === "opfs" ? opfs.projectDir(projectId) : null
  },

  // ---- Project database -------------------------------------------------
  ...projectDbStorage,

  // ---- Binary assets (thumbnails, previews, originals, mask bitmaps) ----
  ...assetStorage,

  // ---- Small key-value state (recent projects, directory handles) -------
  kv: idbKV
}
