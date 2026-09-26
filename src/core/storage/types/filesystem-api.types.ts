export interface ScannedFile {
  file: File
  /** Path relative to the picked root, e.g. "2024/wedding/IMG_0001.CR3". */
  relativePath: string
  handle?: FileSystemFileHandle
  /** Sibling develop sidecars found next to the original, for import hydration. */
  sidecar?: { lumen?: File; xmp?: File }
}
