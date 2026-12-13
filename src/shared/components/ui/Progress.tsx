import * as React from "react"
import { cn } from "@/shared/helpers/cn.helpers"
import type { ProgressProps } from "./types/progress.types"

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(({ className, value = 0, ...props }, ref) => {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div // NOSONAR: styled div track; a native <progress> cannot take this fill markup/transition
      ref={ref}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}
      {...props}
    >
      <div
        className="h-full bg-primary transition-[width] duration-200 ease-out"
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
})
Progress.displayName = "Progress"

export { Progress }
