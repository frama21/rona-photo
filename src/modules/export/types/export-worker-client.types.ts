export interface Pending {
  resolve: (blob: Blob) => void
  reject: (err: Error) => void
}
