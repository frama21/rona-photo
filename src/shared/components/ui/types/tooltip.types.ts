import * as React from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"

import type { BoundaryRect } from "./tooltip-boundary.types"

export type ContentProps = Omit<React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Popup>, "children"> & {
  side?: "top" | "bottom" | "left" | "right"
  sideOffset?: number
  /** The area to stay inside; default the clipping ancestors of the trigger. IconTooltip passes the panel that clips its trigger. */
  boundary?: BoundaryRect | "clipping-ancestors"
  children?: React.ReactNode
}
