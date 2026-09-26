import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"

export interface ItemProps {
  value: string
  children?: React.ReactNode
  disabled?: boolean
}

export type RootProps = Omit<
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Root<string>>,
  "onValueChange"
> & {
  onValueChange?: (value: string) => void
}
