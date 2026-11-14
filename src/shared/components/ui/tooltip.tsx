import * as React from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { cn } from "@/shared/helpers/cn.helper"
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
  ({ className, side, sideOffset = 4, children, ...props }, ref) => (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner side={side} sideOffset={sideOffset} className="z-(--z-popover)">
        <TooltipPrimitive.Popup
          ref={ref}
          role="tooltip"
          className={cn(
            "overflow-hidden rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-e1 animate-fade-in",
            className
          )}
          {...props}
        >
          {children}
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
  children
}: Readonly<{
  label: string
  side?: "top" | "bottom" | "left" | "right"
  children: React.ReactElement
}>) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, IconTooltip }
