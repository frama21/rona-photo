import * as React from "react"

import { cn } from "@/shared/lib/cn"

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-shimmer rounded-md", className)} {...props} />
}
Skeleton.displayName = "Skeleton"

export { Skeleton }
