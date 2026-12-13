import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import type { ChipTabsProps } from "./types"
import { CHIP_CLASS, ICON_TAB_CLASS } from "./constants"
import { Tooltip, TooltipContent, TooltipTrigger } from "./Tooltip"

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
  keepScroll,
  "aria-label": ariaLabel
}: Readonly<ChipTabsProps>): React.JSX.Element {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const listRef = React.useRef<HTMLDivElement>(null)
  const [selected, setSelected] = React.useState(value ?? defaultValue ?? tabs[0]?.value)
  const current = value ?? selected
  // The chosen chip is kept 8 px inside the row's edge, so the first and last pills are never cut off.
  React.useEffect(() => {
    const list = listRef.current
    const tab = list?.querySelector<HTMLElement>('[role="tab"][data-active]')
    if (!list || !tab) return
    const gap = 8
    if (tab.offsetLeft - gap < list.scrollLeft) list.scrollLeft = Math.max(0, tab.offsetLeft - gap)
    else if (tab.offsetLeft + tab.offsetWidth + gap > list.scrollLeft + list.clientWidth)
      list.scrollLeft = tab.offsetLeft + tab.offsetWidth + gap - list.clientWidth
  }, [current])
  return (
    <TabsPrimitive.Root
      ref={rootRef}
      value={value}
      defaultValue={defaultValue ?? tabs[0]?.value}
      onValueChange={v => {
        // A new section starts at its top: the panel may still be scrolled down from the previous one.
        let el = keepScroll ? null : (rootRef.current?.parentElement ?? null)
        while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement
        el?.scrollTo({ top: 0 })
        setSelected(String(v))
        onValueChange?.(String(v))
      }}
      className={className}
    >
      <div className="mb-1 flex items-center gap-1">
        <TabsPrimitive.List
          ref={listRef}
          activateOnFocus
          aria-label={ariaLabel}
          className="no-scrollbar scroll-fade-x relative -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-0.5"
        >
          {tabs.map(tab => [
            tab.separatorBefore ? (
              <span key={`${tab.value}-sep`} aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-border" />
            ) : null,
            tab.icon ? (
              <Tooltip key={tab.value}>
                <TooltipTrigger
                  render={
                    <TabsPrimitive.Tab value={tab.value} aria-label={tab.label} className={ICON_TAB_CLASS}>
                      {tab.icon}
                    </TabsPrimitive.Tab>
                  }
                />
                <TooltipContent className="text-xs">{tab.label}</TooltipContent>
              </Tooltip>
            ) : (
              <TabsPrimitive.Tab key={tab.value} value={tab.value} className={CHIP_CLASS}>
                {tab.label}
              </TabsPrimitive.Tab>
            )
          ])}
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
