import * as React from "react"
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { Check } from "lucide-react"

import type { VariantProps } from "class-variance-authority"
import { cn } from "@/shared/helpers/cn.helpers"
import { checkboxBoxVariants } from "./constants/checkbox.constants"

const Checkbox = React.forwardRef<
  HTMLElement,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & VariantProps<typeof checkboxBoxVariants>
>(({ className, tone, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    // 24 px hit area (WCAG 2.5.8) around the 16 px box; the negative margin keeps the layout the box had.
    className={cn(
      "group peer -m-1 flex size-6 pointer-coarse:-m-3.5 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-xs focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  >
    <span className={checkboxBoxVariants({ tone })}>
      {/* The tick fades and scales in; Reduce animations keeps only the fade. */}
      <CheckboxPrimitive.Indicator className="animate-check-in flex items-center justify-center text-current">
        <Check className="size-3" aria-hidden="true" />
      </CheckboxPrimitive.Indicator>
    </span>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = "Checkbox"

export { Checkbox }
