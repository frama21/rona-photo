import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cn } from "@/shared/helpers/cn.helpers"

/**
 * `activateOnFocus`: arrow keys move focus AND select, like a native tablist (Base UI defaults to manual activation).
 * The active tab's raised pill is one indicator that slides between tabs (Base UI sets --active-tab-* on it), instead of
 * each tab changing its own background.
 */
const TabsList = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>>(
  ({ className, children, ...props }, ref) => (
    <TabsPrimitive.List
      ref={ref}
      activateOnFocus
      className={cn(
        "relative inline-flex h-8 pointer-coarse:h-11 items-center justify-center rounded-lg bg-surface-hover p-0.5 text-muted-foreground",
        className
      )}
      {...props}
    >
      <TabsPrimitive.Indicator className="absolute top-(--active-tab-top) left-(--active-tab-left) h-(--active-tab-height) w-(--active-tab-width) rounded-md bg-surface-raised transition-[left,top,width,height] duration-(--dur-slow) ease-(--ease)" />
      {children}
    </TabsPrimitive.List>
  )
)
TabsList.displayName = "TabsList"

const TabsTrigger = React.forwardRef<HTMLElement, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Tab>>(
  ({ className, ...props }, ref) => (
    <TabsPrimitive.Tab
      ref={ref}
      className={cn(
        "relative z-(--z-sticky) inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium pointer-coarse:h-full pointer-coarse:px-3.5 pointer-coarse:text-sm transition-[color,background-color,scale] duration-(--dur-base) ease-out active:scale-[.97] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-active:text-foreground",
        className
      )}
      {...props}
    />
  )
)
TabsTrigger.displayName = "TabsTrigger"

const TabsContent = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Panel>>(
  ({ className, ...props }, ref) => (
    <TabsPrimitive.Panel
      ref={ref}
      className={cn("focus-inset mt-2 focus-visible:outline-none", className)}
      {...props}
    />
  )
)
TabsContent.displayName = "TabsContent"

export { Tabs } from "./constants/tabs.constants"
export { TabsList, TabsTrigger, TabsContent }
