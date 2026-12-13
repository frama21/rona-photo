import * as React from "react"

import { cn } from "@/shared/helpers/cn.helpers"

function Skeleton({ className, ...props }: Readonly<React.HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn("animate-shimmer rounded-md", className)} {...props} />
}
Skeleton.displayName = "Skeleton"

export { Skeleton }
