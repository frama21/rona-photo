import * as React from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { cn } from "@/shared/helpers/cn.helper"
import { Kbd } from "./kbd"
import { clippingRect } from "./helpers/tooltip-boundary.helper"
import type { BoundaryRect } from "./types/tooltip-boundary.types"
import { Tooltip, TooltipTrigger } from "./constants/tooltip.constant"
import type { ContentProps } from "./types/tooltip.types"

/** Tooltip provider with the UID-specified 300 ms open delay by default. */
function TooltipProvider({
  delay = 300,
  ...props
}: Readonly<React.ComponentProps<typeof TooltipPrimitive.Provider>>) {
  return <TooltipPrimitive.Provider delay={delay} {...props} />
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
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const [boundary, setBoundary] = React.useState<BoundaryRect | "clipping-ancestors">("clipping-ancestors")
  return (
    <Tooltip
      onOpenChange={open => {
        // Measured when it opens: a panel may have been resized or scrolled since the last time.
        if (open && triggerRef.current) setBoundary(clippingRect(triggerRef.current))
      }}
    >
      <TooltipTrigger ref={triggerRef} render={children} />
      <TooltipContent side={side} boundary={boundary}>
        {label}
        {kbd ? <Kbd className="ml-2 h-4 px-1 text-[11px]">{kbd}</Kbd> : null}
      </TooltipContent>
    </Tooltip>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, IconTooltip }
