import * as React from "react"
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"

export type SeparatorProps = React.ComponentPropsWithoutRef<typeof SeparatorPrimitive> & {
  /** Purely visual (default): hidden from assistive tech. */
  decorative?: boolean
}
