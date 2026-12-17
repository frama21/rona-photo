/** An in-memory folder tree that behaves like OPFS or a picked folder: a write lands only when its writable closes. */
export class FakeDir {
  readonly kind = "directory"
  files = new Map<string, { data: Blob; lastModified: number }>()
  dirs = new Map<string, FakeDir>()
  /** Shared by the whole tree: every finished write, in order, and the hook that can fail or hold one. */
  log: string[]
  hooks: { beforeClose?: (name: string) => void | Promise<void> }
  private static clock = 1000

  constructor(
    readonly name = "",
    root?: FakeDir
  ) {
    this.log = root?.log ?? []
    this.hooks = root?.hooks ?? {}
  }

  async getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<FakeDir> {
    let dir = this.dirs.get(name)
    if (!dir && o?.create) this.dirs.set(name, (dir = new FakeDir(name, this)))
    if (!dir) throw new DOMException(name, "NotFoundError")
    return dir
  }

  async getFileHandle(name: string, o?: { create?: boolean }) {
    if (!this.files.has(name)) {
      if (!o?.create) throw new DOMException(name, "NotFoundError")
      this.put(name, "")
    }
    return {
      kind: "file",
      name,
      getFile: async () => {
        const f = this.files.get(name)
        if (!f) throw new DOMException(name, "NotFoundError")
        return new File([f.data], name, { lastModified: f.lastModified })
      },
      createWritable: async () => {
        const parts: BlobPart[] = []
        return {
          write: async (data: BlobPart) => void parts.push(data),
          close: async () => {
            await this.hooks.beforeClose?.(name)
            this.put(name, new Blob(parts))
            this.log.push(name)
          }
        }
      }
    }
  }

  /** The path from here to a folder of this tree, or null when it is elsewhere. */
  async resolve(target: unknown): Promise<string[] | null> {
    if (target === this) return []
    for (const [name, dir] of this.dirs) {
      const below = await dir.resolve(target)
      if (below) return [name, ...below]
    }
    return null
  }

  async removeEntry(name: string): Promise<void> {
    if (!this.files.delete(name) && !this.dirs.delete(name)) throw new DOMException(name, "NotFoundError")
  }

  async *entries() {
    for (const [name, dir] of this.dirs) yield [name, dir] as const
    for (const name of this.files.keys()) yield [name, await this.getFileHandle(name)] as const
  }

  /** Puts a file there directly, as another program would. */
  put(name: string, data: BlobPart): void {
    this.files.set(name, { data: new Blob([data]), lastModified: FakeDir.clock++ })
  }

  /** A file's text, or null when it is not there. */
  async text(name: string): Promise<string | null> {
    return (await this.files.get(name)?.data.text()) ?? null
  }

  /** This folder under the browser's type. */
  get handle(): FileSystemDirectoryHandle {
    return this as unknown as FileSystemDirectoryHandle
  }
}
