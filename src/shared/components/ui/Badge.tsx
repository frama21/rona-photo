import { cn } from "@/shared/helpers"
import { badgeVariants } from "./constants"
import type { BadgeProps } from "./types"

function Badge({ className, variant, ...props }: Readonly<BadgeProps>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
Badge.displayName = "Badge"

export { Badge }
