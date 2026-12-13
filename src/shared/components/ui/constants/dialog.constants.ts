import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

export const Dialog = DialogPrimitive.Root

export const DialogPortal = DialogPrimitive.Portal

export const CENTERED =
  "left-1/2 top-1/2 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg p-6 animate-dialog-in"

/** Phone: full-width sheet from the bottom, top corners radius-xl, safe-area padding; desktop: the centred dialog. */
export const SHEET_OR_CENTERED =
  "inset-x-0 bottom-0 mx-auto w-full max-md:max-w-105 rounded-t-xl border-b-0 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-6 overscroll-contain animate-dialog-auto md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[calc(100%-2rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:border-b md:pb-6"
