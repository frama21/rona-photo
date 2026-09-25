export interface ImportOptions {
  /** Skip files whose pHash closely matches an existing image. */
  skipDuplicates?: boolean
}

export interface ImportSummary {
  imported: number
  skippedDuplicates: number
  unsupported: number
  rawCataloged: number
  errors: Array<{ file: string; message: string }>
}
