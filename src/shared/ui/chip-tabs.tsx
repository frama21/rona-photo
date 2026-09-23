import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"

export interface ChipTab {
  value: string
  label: string
  content: React.ReactNode
}

export interface ChipTabsProps {
  tabs: ChipTab[]
  "aria-label": string
  /** Controlled selection; omit (with `defaultValue`) to let the chips manage it. */
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  className?: string
}

/**
 * A row of pill "chips" that switches between sections in place — the mobile answer to stacked sections the user
 * would otherwise scroll through (UID §8.2). Built on the Tabs primitive, so arrows/Home/End and tab semantics come
 * for free. Only the active section is mounted, and it slides in when chosen.
 */
export function ChipTabs({
  tabs,
  value,
  defaultValue,
  onValueChange,
  className,
  "aria-label": ariaLabel
}: ChipTabsProps): React.JSX.Element {
  return (
    <TabsPrimitive.Root
      value={value}
      defaultValue={defaultValue ?? tabs[0]?.value}
      onValueChange={v => onValueChange?.(String(v))}
      className={className}
    >
      <TabsPrimitive.List
        activateOnFocus
        aria-label={ariaLabel}
        className="no-scrollbar -mx-1 mb-2 flex items-center gap-1.5 overflow-x-auto px-1 py-0.5"
      >
        {tabs.map(tab => (
          <TabsPrimitive.Tab
            key={tab.value}
            value={tab.value}
            className="h-8 shrink-0 rounded-full border border-panel-border px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out hover:text-foreground focus-visible:outline-none active:scale-95 data-active:border-transparent data-active:bg-foreground data-active:text-background pointer-coarse:h-10 pointer-coarse:px-4 pointer-coarse:text-sm"
          >
            {tab.label}
          </TabsPrimitive.Tab>
        ))}
      </TabsPrimitive.List>
      {tabs.map(tab => (
        <TabsPrimitive.Panel
          key={tab.value}
          value={tab.value}
          className="animate-sub-in focus-visible:outline-none"
        >
          {tab.content}
        </TabsPrimitive.Panel>
      ))}
    </TabsPrimitive.Root>
  )
}
