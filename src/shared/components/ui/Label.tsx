import * as React from "react"

import { cn } from "@/shared/helpers/cn.helpers"

/** A native <label>: pair it with a control through `htmlFor`/`id`. */
const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
  ({ className, ...props }, ref) => (
    // The control is associated by the caller (htmlFor) or by nesting it.
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control
    <label
      ref={ref}
      className={cn(
        "text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
        className
      )}
      {...props}
    />
  )
)
Label.displayName = "Label"

export { Label }
