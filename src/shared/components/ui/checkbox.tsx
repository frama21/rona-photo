import * as React from "react"
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { Check } from "lucide-react"

import { cn } from "@/shared/helpers/cn.helper"

const Checkbox = React.forwardRef<HTMLElement, React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>>(
  ({ className, ...props }, ref) => (
    <CheckboxPrimitive.Root
      ref={ref}
      // 24 px hit area (WCAG 2.5.8) around the 16 px box; the negative margin keeps the layout the box had.
      className={cn(
        "group peer -m-1 flex size-6 pointer-coarse:-m-3.5 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-sm focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span className="flex size-4 items-center justify-center rounded-sm border border-border-strong transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out group-active:scale-90 group-data-checked:border-accent group-data-checked:bg-accent group-data-checked:text-accent-foreground group-data-indeterminate:border-accent group-data-indeterminate:bg-accent group-data-indeterminate:text-accent-foreground">
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
          <Check className="size-3" aria-hidden="true" />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  )
)
Checkbox.displayName = "Checkbox"

export { Checkbox }
