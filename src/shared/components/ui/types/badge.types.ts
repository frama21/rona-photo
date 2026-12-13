import * as React from "react"
import type { VariantProps } from "class-variance-authority"
import { badgeVariants } from "@/shared/components/ui/constants/badge.constants"

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
