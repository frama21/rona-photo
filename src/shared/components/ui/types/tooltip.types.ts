import * as React from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"

export type ContentProps = Omit<React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Popup>, "children"> & {
  side?: "top" | "bottom" | "left" | "right"
  sideOffset?: number
  children?: React.ReactNode
}
