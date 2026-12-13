import { cn } from "@/shared/helpers/cn.helpers"
import { badgeVariants } from "./constants/badge.constants"
import type { BadgeProps } from "./types/badge.types"

function Badge({ className, variant, ...props }: Readonly<BadgeProps>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
Badge.displayName = "Badge"

export { Badge }
