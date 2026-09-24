import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"

interface ChipTab {
  value: string
  label: string
  content: React.ReactNode
}

interface ChipTabsProps {
  tabs: ChipTab[]
  "aria-label": string
  /** Controlled selection; omit (with `defaultValue`) to let the chips manage it. */
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  className?: string
  /** Controls at the end of the chip row (e.g. a Done button); they stay put while the chips scroll. */
  trailing?: React.ReactNode
}

/** The pill look, for chip-style buttons that open something instead of switching a tab. */
export const CHIP_CLASS =
  "h-8 shrink-0 rounded-full border border-panel-border px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out hover:text-foreground focus-visible:outline-none active:scale-95 data-active:border-transparent data-active:bg-foreground data-active:text-background pointer-coarse:h-9 pointer-coarse:px-3 pointer-coarse:text-sm"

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
  trailing,
  "aria-label": ariaLabel
}: ChipTabsProps): React.JSX.Element {
  const rootRef = React.useRef<HTMLDivElement>(null)
  return (
    <TabsPrimitive.Root
      ref={rootRef}
      value={value}
      defaultValue={defaultValue ?? tabs[0]?.value}
      onValueChange={v => {
        // A new section starts at its top: the panel may still be scrolled down from the previous one.
        let el = rootRef.current?.parentElement ?? null
        while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement
        el?.scrollTo({ top: 0 })
        onValueChange?.(String(v))
      }}
      className={className}
    >
      <div className="mb-1 flex items-center gap-1">
        <TabsPrimitive.List
          activateOnFocus
          aria-label={ariaLabel}
          className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-0.5"
        >
          {tabs.map(tab => (
            <TabsPrimitive.Tab key={tab.value} value={tab.value} className={CHIP_CLASS}>
              {tab.label}
            </TabsPrimitive.Tab>
          ))}
        </TabsPrimitive.List>
        {trailing}
      </div>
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
