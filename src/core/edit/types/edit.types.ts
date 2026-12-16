import type { ImageRecord } from "@/core/entities/image-record"

/** The parts of a photo's record that the edit rules read and write. */
export type EditState = Pick<
  ImageRecord,
  "editSettings" | "masks" | "history" | "historyIndex" | "snapshots" | "processed" | "editedAt"
>

/** What a photo looks like at one moment. */
export type Look = Pick<ImageRecord, "editSettings" | "masks">

/** The identity and time of a new history step or snapshot; the caller makes them. */
export interface Stamp {
  id: string
  at: string
}
