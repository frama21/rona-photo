import * as React from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { cn } from "@/shared/helpers/cn.helpers"
import { Kbd } from "./Kbd"
import { clippingRect } from "./helpers/tooltip-boundary.helpers"
import type { BoundaryRect } from "./types/tooltip-boundary.types"
import { Tooltip, TooltipTrigger } from "./constants/tooltip.constants"
import { iconTipHandle } from "./helpers/tooltip-handle.helpers"
import { HostedContext } from "./constants/tooltip-hosted.constants"
import type { ContentProps, TipPayload } from "./types/tooltip.types"

/**
 * The one tooltip root behind every IconTooltip. A page has hundreds of icon buttons and they re-render together; a root, a
 * positioner and a popup for each of them was the costliest part of a slider drag. Only the open tooltip renders content.
 */
function SharedTooltip() {
  const [boundary, setBoundary] = React.useState<BoundaryRect | "clipping-ancestors">("clipping-ancestors")
  return (
    <TooltipPrimitive.Root
      handle={iconTipHandle()}
      onOpenChange={(open, details) => {
        // Measured when it opens: a panel may have been resized or scrolled since the last time.
        if (open && details.trigger instanceof HTMLElement) setBoundary(clippingRect(details.trigger))
      }}
    >
      {({ payload }: { payload: TipPayload | undefined }) =>
        payload ? (
          <TooltipContent side={payload.side} boundary={boundary}>
            {payload.label}
            {payload.kbd ? <Kbd className="ml-2 h-4 px-1 text-[11px]">{payload.kbd}</Kbd> : null}
          </TooltipContent>
        ) : null
      }
    </TooltipPrimitive.Root>
  )
}

/** Tooltip provider with the UID-specified 300 ms open delay by default; it also hosts the shared icon tooltip. */
function TooltipProvider({
  delay = 300,
  children,
  ...props
}: Readonly<React.ComponentProps<typeof TooltipPrimitive.Provider>>) {
  const hosted = React.useContext(HostedContext)
  return (
    <TooltipPrimitive.Provider delay={delay} {...props}>
      <HostedContext.Provider value={true}>{children}</HostedContext.Provider>
      {hosted ? null : <SharedTooltip />}
    </TooltipPrimitive.Provider>
  )
}

const TooltipContent = React.forwardRef<HTMLDivElement, ContentProps>(
  ({ className, side, sideOffset = 8, boundary = "clipping-ancestors", children, ...props }, ref) => (
    <TooltipPrimitive.Portal>
      {/* Flips to the opposite side when the asked one does not fit, and shifts to stay 8 px inside the edge of whatever clips
          the trigger (a scrolling panel, the Crop panel) or the screen; the arrow keeps pointing at the trigger's centre. */}
      <TooltipPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        collisionBoundary={boundary}
        collisionPadding={8}
        className="z-(--z-popover)"
      >
        <TooltipPrimitive.Popup
          ref={ref}
          role="tooltip"
          className={cn(
            // Grows from the arrow's side; the next tooltip within 300 ms (data-instant) appears with no animation.
            "relative origin-(--transform-origin) rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-e1 transition-[opacity,scale] duration-(--dur-fast) ease-out data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 data-instant:transition-none",
            className
          )}
          {...props}
        >
          {children}
          <TooltipPrimitive.Arrow className="size-2 rotate-45 border-border bg-popover data-[side=top]:-bottom-1 data-[side=top]:border-r data-[side=top]:border-b data-[side=bottom]:-top-1 data-[side=bottom]:border-t data-[side=bottom]:border-l data-[side=left]:-right-1 data-[side=left]:border-t data-[side=left]:border-r data-[side=right]:-left-1 data-[side=right]:border-b data-[side=right]:border-l" />
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
)
TooltipContent.displayName = "TooltipContent"

/**
 * Wraps a single trigger element (usually an icon-only Button) with a styled tooltip, so icon buttons explain
 * themselves on hover/focus. The child must forward its ref and props (Button does). `label` should match the
 * trigger's aria-label so pointer and screen-reader users hear the same thing.
 */
function IconTooltip({
  label,
  side = "bottom",
  kbd,
  children
}: Readonly<{
  label: string
  side?: "top" | "bottom" | "left" | "right"
  /** The shortcut, when there is one (design system: always include it; it is how people learn shortcuts). */
  kbd?: string
  children: React.ReactElement
}>) {
  const payload = React.useMemo<TipPayload>(() => ({ label, side, kbd }), [label, side, kbd])
  // A detached trigger: no root, positioner or popup of its own (they live once in `SharedTooltip`).
  return <TooltipPrimitive.Trigger handle={iconTipHandle()} payload={payload} render={children} />
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, IconTooltip }
