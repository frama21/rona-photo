import * as React from "react"
import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"

export type RootProps = Omit<
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Root>,
  "value" | "defaultValue" | "onValueChange" | "multiple"
> &
  (
    | {
        type: "single"
        /** Accepted for v1.x call sites; Base UI single mode is always collapsible. */
        collapsible?: boolean
        value?: string
        defaultValue?: string
        onValueChange?: (value: string) => void
      }
    | { type: "multiple"; value?: string[]; defaultValue?: string[]; onValueChange?: (value: string[]) => void }
  )
