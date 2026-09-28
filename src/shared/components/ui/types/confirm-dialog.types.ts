export interface ConfirmOptions {
  title: string
  description?: string
  /** The confirming button's text (defaults to OK). */
  confirmLabel?: string
  /** Styles the confirming button as destructive (delete, clear, reset). */
  destructive?: boolean
}

export interface PromptOptions {
  title: string
  /** The text field's accessible label. */
  label: string
  defaultValue?: string
  confirmLabel?: string
}

/** One open request: a yes/no confirmation or a single text field. */
export type DialogRequest =
  | (ConfirmOptions & { kind: "confirm"; resolve: (ok: boolean) => void })
  | (PromptOptions & { kind: "prompt"; resolve: (value: string | null) => void })
