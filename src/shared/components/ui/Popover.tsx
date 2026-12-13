import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "@/shared/helpers/cn.helpers"
import type { ContentProps } from "./types/popover.types"

const PopoverContent = React.forwardRef<HTMLDivElement, ContentProps>(
  ({ className, side, align = "center", sideOffset = 4, children, ...props }, ref) => (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner side={side} align={align} sideOffset={sideOffset} className="z-(--z-popover)">
        <PopoverPrimitive.Popup
          ref={ref}
          className={cn(
            "w-72 rounded-md border border-border bg-popover p-4 text-popover-foreground shadow-e1 outline-none animate-fade-in",
            className
          )}
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
)
PopoverContent.displayName = "PopoverContent"

export { PopoverContent }
export { Popover, PopoverTrigger } from "./constants/popover.constants"
