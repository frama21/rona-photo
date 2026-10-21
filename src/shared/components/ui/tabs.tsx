import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cn } from "@/shared/helpers/cn.helper"

/** `activateOnFocus`: arrow keys move focus AND select, like a native tablist (Base UI defaults to manual activation). */
const TabsList = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>>(
  ({ className, ...props }, ref) => (
    <TabsPrimitive.List
      ref={ref}
      activateOnFocus
      className={cn(
        "inline-flex h-8 pointer-coarse:h-11 items-center justify-center rounded-lg bg-surface-hover p-0.5 text-muted-foreground",
        className
      )}
      {...props}
    />
  )
)
TabsList.displayName = "TabsList"

const TabsTrigger = React.forwardRef<HTMLElement, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Tab>>(
  ({ className, ...props }, ref) => (
    <TabsPrimitive.Tab
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium pointer-coarse:h-full pointer-coarse:px-3.5 pointer-coarse:text-sm transition-[color,background-color,scale] duration-(--dur-base) ease-out active:scale-[.97] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-active:bg-surface-raised data-active:text-foreground",
        className
      )}
      {...props}
    />
  )
)
TabsTrigger.displayName = "TabsTrigger"

const TabsContent = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Panel>>(
  ({ className, ...props }, ref) => (
    <TabsPrimitive.Panel ref={ref} className={cn("mt-2 focus-visible:outline-none", className)} {...props} />
  )
)
TabsContent.displayName = "TabsContent"

export { Tabs } from "./constants/tabs.constant"
export { TabsList, TabsTrigger, TabsContent }
