import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { VariantProps } from "class-variance-authority"
import { buttonVariants } from "@/shared/components/ui/constants/button.constant"

export interface ButtonProps
  extends React.ComponentPropsWithoutRef<typeof ButtonPrimitive>, VariantProps<typeof buttonVariants> {
  /**
   * A job started by this button is running: shows a spinner in place of the icon, sets `aria-busy` and ignores
   * clicks (no duplicate submission) while keeping keyboard focus on the button.
   */
  loading?: boolean
}
