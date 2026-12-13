import type { MessageKey } from "@/shared/i18n"

/** The message the HUD is showing; `id` changes on every `showAction` so the pill replays its pop. */
export interface ActionHudState {
  id: number
  message: string
}

/** The translate function the HUD helpers take (the `t` from `useT()`). */
export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string
