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

  async initialize(): Promise<boolean> {
    try {
      if (!("storage" in navigator) || !navigator.storage.getDirectory) return false
      this.root = await navigator.storage.getDirectory()
      // Probe writability (some browsers expose OPFS but not createWritable)
      const probe = await this.root.getFileHandle(".lumen-probe", { create: true })
      if (typeof probe.createWritable !== "function") return false
      const w = await probe.createWritable()
      await w.close()
      await this.root.removeEntry(".lumen-probe")
      return true
    } catch {
      this.root = null
      return false
    }
  }

  get available(): boolean {
    return this.root !== null
  }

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

  async writeFile(pathSegments: string[], fileName: string, data: Blob | string): Promise<void> {
    const dir = await this.getDir(pathSegments, true)
    if (!dir) throw new Error("OPFS unavailable")
    const handle = await dir.getFileHandle(fileName, { create: true })
    const writable = await handle.createWritable()
    await writable.write(data)
    await writable.close()
  }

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

  async deleteFile(pathSegments: string[], fileName: string): Promise<void> {
    const dir = await this.getDir(pathSegments, false)
    if (!dir) return
    try {
      await dir.removeEntry(fileName)
    } catch {
      /* already gone */
    }
  }

  async deleteDir(pathSegments: string[]): Promise<void> {
    if (!this.root || pathSegments.length === 0) return
    const parent = await this.getDir(pathSegments.slice(0, -1), false)
    if (!parent) return
    try {
      await parent.removeEntry(pathSegments[pathSegments.length - 1], { recursive: true })
    } catch {
      /* already gone */
    }
  }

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
   * Atomic-ish JSON write with backup (TDD §6.2): write .tmp, back up current, replace.
   * OPFS has no rename, so replacement is a rewrite; the .bak copy guards corruption.
   */
  async atomicWriteJSON(pathSegments: string[], fileName: string, data: unknown): Promise<void> {
    const json = JSON.stringify(data)
    await this.writeFile(pathSegments, `${fileName}.tmp`, json)
    const existing = await this.readFile(pathSegments, fileName)
    if (existing) {
      await this.writeFile(pathSegments, `${fileName}.bak`, await existing.text())
    }
    await this.writeFile(pathSegments, fileName, json)
    await this.deleteFile(pathSegments, `${fileName}.tmp`)
  }

  async readJSON<T>(pathSegments: string[], fileName: string): Promise<T | null> {
    const file = await this.readFile(pathSegments, fileName)
    if (!file) return null
    try {
      return JSON.parse(await file.text()) as T
    } catch {
      // Corrupted main file — try the backup (PRD §5.5 reliability)
      const bak = await this.readFile(pathSegments, `${fileName}.bak`)
      if (!bak) return null
      try {
        return JSON.parse(await bak.text()) as T
      } catch {
        return null
      }
    }
  }
}
