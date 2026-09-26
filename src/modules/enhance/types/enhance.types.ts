import type * as React from "react"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { EnhanceMode } from "@/shared/services/enhance/types/enhance-image.types"

export type OptionType = "denoise" | "superres"

/** The Enhancement dialog's choices, shared by its parts. Reset each time it opens. */
export interface EnhanceState {
  selected: OptionType | null
  strength: number
  scale: 2 | 4
  mode: EnhanceMode
  /** Whether each model is installed (probed when the dialog opens). */
  models: { denoise: boolean; superres: boolean }
  set: (patch: Partial<Omit<EnhanceState, "set" | "reset">>) => void
  /** Back to the defaults (keeps the probed models). */
  reset: () => void
}

/** The photos a run acts on: RAW only; the rest are skipped. */
export interface EnhanceTargets {
  rawTargets: ImageRecord[]
  rawCount: number
  skipped: number
  previewImage: ImageRecord | null
}

export interface SourcePreviewProps {
  image: ImageRecord
  caption: string
}

export interface OptionCardProps {
  selected: boolean
  icon: React.ReactNode
  title: string
  desc: string
  note?: string
  onSelect: () => void
}
