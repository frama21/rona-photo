import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"

export type ContentProps = Omit<React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Popup>, "children"> & {
  side?: React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Positioner>["side"]
  align?: React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Positioner>["align"]
  sideOffset?: number
  children?: React.ReactNode
}
