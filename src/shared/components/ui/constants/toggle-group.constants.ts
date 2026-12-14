import * as React from "react"
import type { VariantProps } from "class-variance-authority"
import { toggleVariants } from "@/shared/components/ui/Toggle"

export const ToggleGroupContext = React.createContext<VariantProps<typeof toggleVariants>>({
  variant: "default",
  size: "default"
})
