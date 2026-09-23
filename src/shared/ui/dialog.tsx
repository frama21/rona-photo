import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { X } from "lucide-react"

import { cn } from "../lib/cn"
import { useT } from "@shared/i18n"

const Dialog = DialogPrimitive.Root

/** The last element focused outside any dialog: where focus goes back to when a store-driven dialog (no trigger) closes. */
let lastFocusedOutside: HTMLElement | null = null
if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    e => {
      const t = e.target
      if (t instanceof HTMLElement && !t.closest('[role="dialog"], [data-base-ui-focus-guard]'))
        lastFocusedOutside = t
    },
    true
  )
}

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Backdrop>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Backdrop
    ref={ref}
    className={cn("fixed inset-0 z-400 bg-black/60 animate-fade-in", className)}
    {...props}
  />
))
DialogOverlay.displayName = "DialogOverlay"

/**
 * Base UI modal dialog. It replaced the Radix one together with Select (WP-2.2): a Base UI popup portaled out of a
 * Radix modal dialog is inert, so the two libraries cannot share an overlay stack.
 */
const DialogContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Popup>
>(({ className, children, ...props }, ref) => {
  const t = useT()
  const openerRef = React.useRef<HTMLElement | null>(null)
  // A dialog that mounts already open (a lazy-loaded one) is not focused by the primitive: put focus inside so Tab is
  // trapped from the first press, and hand it back to the opener when the dialog goes away (SRS-CTL-018, WCAG 2.4.3).
  // The popup is portaled after this component mounts, so this runs when the node attaches, not in an effect.
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
      if (node) {
        openerRef.current = lastFocusedOutside
        if (!node.contains(document.activeElement)) {
          const first = node.querySelector<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
          ;(first ?? node).focus({ preventScroll: true })
        }
      } else {
        const opener = openerRef.current
        openerRef.current = null
        // After React has removed the popup: if nothing took focus, give it back to the opener.
        setTimeout(() => {
          if (opener?.isConnected && (!document.activeElement || document.activeElement === document.body))
            opener.focus({ preventScroll: true })
        }, 0)
      }
    },
    [ref]
  )

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        ref={setRefs}
        className={cn(
          "fixed left-1/2 top-1/2 z-500 grid max-h-[85vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border border-border bg-background p-6 shadow-e2 animate-dialog-in",
          className
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label={t("ui.dialog.close")}
          className="absolute right-3 top-3 flex items-center justify-center rounded-sm opacity-70 pointer-coarse:right-1 pointer-coarse:top-1 pointer-coarse:size-11 transition-opacity duration-(--dur-base) hover:opacity-100 focus-visible:outline-none disabled:pointer-events-none"
        >
          <X className="size-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
})
DialogContent.displayName = "DialogContent"

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)} {...props} />
}
DialogHeader.displayName = "DialogHeader"

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />
}
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-base font-semibold leading-none tracking-tight", className)}
    {...props}
  />
))
DialogTitle.displayName = "DialogTitle"

const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
))
DialogDescription.displayName = "DialogDescription"

export {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
  DialogClose
}
