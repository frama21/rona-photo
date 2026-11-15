/** Where the stack sits (design system: Toast, `data-position`). Without one: bottom right on a desktop, bottom centre on a phone. */
export type ToastPosition =
  "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right"

export type ToastType = "success" | "error" | "info" | "warning"

export interface ToastOptions {
  type?: ToastType
  title: string
  description?: string
  /** Auto-dismiss delay in ms. Defaults to 4000 (UID §10.2); 0 keeps it until dismissed. */
  duration?: number
  /** One button next to the text (e.g. "Update now"); clicking it runs `onClick` and dismisses the toast. */
  action?: { label: string; onClick: () => void }
}

export interface ToastItem {
  id: number
  type: ToastType
  title: string
  description?: string
  duration: number
  action?: NonNullable<ToastOptions["action"]>
}
