import { cn } from "@/shared/helpers/cn.helper"
import { badgeVariants } from "./constants/badge.constant"
import type { BadgeProps } from "./types/badge.types"

function Badge({ className, variant, ...props }: Readonly<BadgeProps>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
Badge.displayName = "Badge"

export { Badge }
