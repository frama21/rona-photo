import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { X } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { DialogPortal } from "./constants/dialog.constants"
import { lastFocusOutsideDialogs } from "./services/focus-return.service"
import type { DialogLayout } from "./types/dialog.types"
import { CENTERED, SHEET_OR_CENTERED } from "./constants/dialog.constants"

const DialogOverlay = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Backdrop>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Backdrop
    ref={ref}
    className={cn("fixed inset-0 z-(--z-dialog) bg-(--scrim) animate-fade-in", className)}
    {...props}
  />
))
DialogOverlay.displayName = "DialogOverlay"

const DialogContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Popup> & { layout?: DialogLayout }
>(({ className, children, layout = "auto", ...props }, ref) => {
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
        openerRef.current = lastFocusOutsideDialogs()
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
        data-modal="true"
        ref={setRefs}
        className={cn(
          "fixed z-(--z-dialog) grid max-h-[85dvh] max-w-lg gap-4 overflow-y-auto border border-border bg-surface-raised shadow-e2",
          layout === "center" ? CENTERED : SHEET_OR_CENTERED,
          className
        )}
        {...props}
      >
        {layout === "auto" ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-2 h-1 w-9 -translate-x-1/2 rounded-full bg-border-strong md:hidden"
          />
        ) : null}
        {children}
        <DialogPrimitive.Close
          aria-label={t("ui.dialog.close")}
          className="absolute right-4 top-[19px] inline-flex size-8 items-center justify-center rounded-md text-fg-muted transition-colors duration-(--dur-fast) hover:bg-[color-mix(in_srgb,var(--fg)_6%,transparent)] hover:text-fg focus-visible:outline-none disabled:pointer-events-none pointer-coarse:right-2 pointer-coarse:top-[13px] pointer-coarse:size-11"
        >
          <X className="size-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
})
DialogContent.displayName = "DialogContent"

function DialogHeader({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  // Left-aligned on every layout (design guide Dialog, SettingsDialog); the right padding keeps the title clear of the close button.
  return <div className={cn("flex flex-col gap-1.5 pr-8 text-left", className)} {...props} />
}
DialogHeader.displayName = "DialogHeader"

function DialogFooter({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  // One row, right-aligned, on every layout: cancel (text) then the primary action; never stacked (design guide Dialog).
  return <div className={cn("flex flex-row flex-nowrap items-center justify-end gap-2", className)} {...props} />
}
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-base leading-[22px] font-semibold", className)}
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

export { Dialog } from "./constants/dialog.constants"
export { DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription }
