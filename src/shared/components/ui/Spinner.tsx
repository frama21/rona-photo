import type * as React from "react"
import { cn } from "@/shared/helpers/cn.helpers"

/** An unknown-length process (design system: Spinner): a 16 px ring, 2 px `surface-3`, the top arc `accent-strong`. Decorative; the caller says what is busy. */
export function Spinner({ className, ...rest }: Readonly<React.HTMLAttributes<HTMLSpanElement>>) {
  return (
    <span
      aria-hidden="true"
      {...rest}
      className={cn(
        "inline-block size-4 shrink-0 animate-[spin_0.8s_linear_infinite] rounded-full border-2 border-surface-3 border-t-accent-strong",
        className
      )}
    />
  )
}
