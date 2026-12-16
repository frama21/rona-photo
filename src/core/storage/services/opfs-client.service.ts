/**
 * OPFS (Origin Private File System) client — primary storage backend (TDD §6.2).
 * Layout per project:
 *   /<projectId>/project-db.json
 *   /<projectId>/thumbnails/{sm|md|lg}/<imageId>.jpg
 *   /<projectId>/previews/preview/<imageId>.jpg
 *   /<projectId>/originals/<imageId>.<ext>   (fallback-mode projects only)
 */

export class OPFSClient {
  private root: FileSystemDirectoryHandle | null = null

  /**
   * Opens the OPFS root and checks that it is writable.
   * @returns True when OPFS can be used.
   */
  async initialize(): Promise<boolean> {
    try {
      if (!("storage" in navigator) || !navigator.storage.getDirectory) return false
      this.root = await navigator.storage.getDirectory()
      // Probe writability (some browsers expose OPFS but not createWritable)
      const probe = await this.root.getFileHandle(".rona-probe", { create: true })
      if (typeof probe.createWritable !== "function") return false
      const w = await probe.createWritable()
      await w.close()
      await this.root.removeEntry(".rona-probe")
      return true
    } catch {
      this.root = null
      return false
    }
  }

  get available(): boolean {
    return this.root !== null
  }

  /**
   * Walks (and optionally creates) nested directories under the root.
   * @param segments - Directory names from the root.
   * @param create - Create missing directories.
   * @returns The directory, or null when missing or OPFS is unavailable.
   */
  private async getDir(segments: string[], create: boolean): Promise<FileSystemDirectoryHandle | null> {
    if (!this.root) return null
    let dir: FileSystemDirectoryHandle = this.root
    try {
      for (const segment of segments) {
        dir = await dir.getDirectoryHandle(segment, { create })
      }
      return dir
    } catch {
      return null
    }
  }

  /**
   * The folder of a project (created when missing): where an OPFS project keeps its shared catalog.
   * @param projectId - The project id.
   * @returns The folder, or null when OPFS is unavailable.
   */
  projectDir(projectId: string): Promise<FileSystemDirectoryHandle | null> {
    return this.getDir([projectId], true)
  }

  /**
   * Writes a file, creating its directories.
   * @param pathSegments - Directory names from the root.
   * @param fileName - The file name.
   * @param data - The file contents.
   */
  async writeFile(pathSegments: string[], fileName: string, data: Blob | string): Promise<void> {
    const dir = await this.getDir(pathSegments, true)
    if (!dir) throw new Error("OPFS unavailable")
    const handle = await dir.getFileHandle(fileName, { create: true })
    const writable = await handle.createWritable()
    await writable.write(data)
    await writable.close()
  }

  /**
   * Reads a file.
   * @param pathSegments - Directory names from the root.
   * @param fileName - The file name.
   * @returns The file, or null when it does not exist.
   */
  async readFile(pathSegments: string[], fileName: string): Promise<File | null> {
    const dir = await this.getDir(pathSegments, false)
    if (!dir) return null
    try {
      const handle = await dir.getFileHandle(fileName)
      return await handle.getFile()
    } catch {
      return null
    }
  }

  /**
   * Deletes a file; a missing file is not an error.
   * @param pathSegments - Directory names from the root.
   * @param fileName - The file name.
   */
  async deleteFile(pathSegments: string[], fileName: string): Promise<void> {
    const dir = await this.getDir(pathSegments, false)
    if (!dir) return
    try {
      await dir.removeEntry(fileName)
    } catch {
      /* already gone */
    }
  }

  /**
   * Deletes a directory and everything in it.
   * @param pathSegments - Directory names from the root, ending with the one to delete.
   */
  async deleteDir(pathSegments: string[]): Promise<void> {
    if (!this.root || pathSegments.length === 0) return
    const parent = await this.getDir(pathSegments.slice(0, -1), false)
    if (!parent) return
    try {
      await parent.removeEntry(pathSegments.at(-1)!, { recursive: true })
    } catch {
      /* already gone */
    }
  }

  /**
   * Names of the subdirectories of a directory.
   * @param pathSegments - Directory names from the root.
   * @returns The directory names.
   */
  async listDirs(pathSegments: string[]): Promise<string[]> {
    const dir = await this.getDir(pathSegments, false)
    if (!dir) return []
    const names: string[] = []
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind === "directory") names.push(name)
    }
    return names
  }

  /**
   * Writes a JSON file after keeping the previous contents in `.bak` (TDD §6.2). `createWritable` swaps the file in on
   * close, so a write that is cut short leaves the old one.
   * @param pathSegments - Directory names from the root.
   * @param fileName - The JSON file's name.
   * @param data - The value to serialise.
   * @returns False when the backup could not be written (the main file was).
   */
  async atomicWriteJSON(pathSegments: string[], fileName: string, data: unknown): Promise<boolean> {
    const json = JSON.stringify(data)
    const existing = await this.readFile(pathSegments, fileName)
    const backedUp =
      !existing ||
      (await this.writeFile(pathSegments, `${fileName}.bak`, existing).then(
        () => true,
        () => false
      ))
    await this.writeFile(pathSegments, fileName, json)
    if ((await (await this.readFile(pathSegments, fileName))?.text()) !== json)
      throw new Error(`${fileName} could not be read back`)
    return backedUp
  }

  /**
   * Reads a JSON file, falling back to its `.bak` copy when the main file is missing or corrupt.
   * @param pathSegments - Directory names from the root.
   * @param fileName - The JSON file's name.
   * @returns The parsed value, or null.
   */
  async readJSON<T>(pathSegments: string[], fileName: string): Promise<T | null> {
    for (const name of [fileName, `${fileName}.bak`]) {
      const file = await this.readFile(pathSegments, name)
      if (!file) continue
      try {
        return JSON.parse(await file.text()) as T
      } catch {
        // Corrupted file: try the backup next (PRD §5.5 reliability).
      }
    }
    return null
  }
}
